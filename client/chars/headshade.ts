// Shader pieces for everything above the collar: skin, lids, eyes, hair. material.ts splices these into the one character shader.
// Shared inputs: uFace = (freckles, age, lash line, 1 for light skin .. 0 for dark), vStrand = view-space hair direction.
import { MAT } from './rig.ts';

export const HEAD_PARS = /* glsl */`
uniform vec4 uFace; varying vec3 vStrand; vec3 gEmit = vec3(0.); float gSpec = 1.;
float lidEdge(float az) { float t = clamp(abs(az < 0. ? az / .88 : az), 0., 1.); return .56 * pow(max(0., 1. - pow(t, 2.1)), .58) + .045 * az - .012; }
/** Fine lines of an older face, as a height in 0..1 grooves: forehead, crow's feet, under the eye. */
float lines(vec3 b) {
  float X = abs(b.x), w = .0014 * sin(b.x * 60.) + .001 * sin(b.x * 150. + 1.), g = 0.;
  for (int i = 0; i < 3; i++) { float y = 1.7165 + float(i) * .0112 + w * (1. + float(i) * .4); g += exp(-pow((b.y - y) / .0017, 2.)) * smoothstep(.066 - float(i) * .008, .04, X) * step(.04, b.z); }
  vec2 c = vec2(X - .078, b.y - 1.648); float a = atan(c.y, c.x), r = length(c); g += pow(.5 + .5 * cos(a * 9.), 7.) * smoothstep(1.1, .7, abs(a)) * smoothstep(.006, .012, r) * smoothstep(.026, .016, r) * step(.0, b.z);
  return clamp(g, 0., 1.);
}
`;
/** Strands from position and direction alone, so they never bunch where locks meet. Two offset grids of small patches, each
 *  combed along the local direction about its own centre, fade into one another: like overlapping wisps. */
export const STRANDS = /* glsl */`
float wisps(vec3 p, vec3 T, vec3 S, float across, float along) {
  float h = 0., sum = 0.;
  for (int k = 0; k < 2; k++) {
    vec3 g = p / .026 + float(k) * .5, c = floor(g), q = g - c - .5; float w = max(.36 - dot(q, q), 0.) + .001; w *= w;
    float r = fract(dot(c, vec3(.7548, .5698, .4301)) + float(k) * .37); h += w * det(vec2(dot(q, S) * .026 * across + r, dot(q, T) * .026 * along + r * 7.), 7.); sum += w;
  }
  return h / sum;
}
`;
/** Skin and lids. Writes alb, rgh, normal. */
export const SKIN = /* glsl */`
  gSSS = 1.; vec3 b = vBind; float X = abs(b.x), light = uFace.w, hd = bumpBy(normal, suv * 34., 5., .00006);
  float mott = vn2(suv * 30.) * .6 + vn2(suv * 75.) * .4; alb *= mix(vec3(2.05, 1.8, 1.62), vec3(.95, .85, .78), light); alb = mix(vec3(dot(alb, vec3(.3, .59, .11))), alb, mix(.84, .95, light)); alb *= .97 + .06 * mott;
  alb = mix(alb, alb * mix(vec3(1.75, 1.02, .95), vec3(1.1, .7, .66), light), vPaint.y * mix(.5, .48, light));
  rgh = mix(.54, .54, light) + .08 * (hd - .5);
  if (b.y > 1.5) {
    // Colour zones, the way a painter would block a head: warm middle, slightly golden brow, cooler jaw.
    float midz = exp(-pow((b.y - 1.615) / .03, 2.)) * smoothstep(.02, .07, b.z), brow = smoothstep(1.69, 1.73, b.y);
    alb *= mix(vec3(1.), vec3(1.03, .95, .93), midz); alb *= mix(vec3(1.), vec3(1.01, .995, .95), brow); rgh -= .07 * smoothstep(.03, .0, X) * smoothstep(.07, .1, b.z);
    vec3 lip = mix(alb * vec3(.98, .6, .58), alb * vec3(.95, .5, .5) + vec3(.02, .0, .004), light); alb = mix(alb, lip, vPaint.x * .85); rgh = mix(rgh, .4, vPaint.x);
    alb *= 1. - vec3(.5, .68, .7) * vPaint.z;
    if (uFace.x > .01) { // freckles: a few sizes, thick over the nose and cheeks, none in rows
      vec2 q = vec2(atan(b.x, b.z + .02) * .11, b.y); float f = 0.; for (int k = 0; k < 2; k++) { vec2 p = q * (k == 0 ? 270. : 430.) + float(k) * 17.; vec2 i = floor(p); float h = h21(i), rad = .12 + .22 * h21(i + 7.); f = max(f, step(.52, h) * smoothstep(rad, rad * .45, length(fract(p) - .5 - (vec2(h21(i + 3.), h21(i + 5.)) - .5) * .5))); }
      float zone = exp(-pow((b.y - 1.622) / .02, 2.)) * smoothstep(.085, .035, X) + .25 * smoothstep(1.7, 1.73, b.y); alb = mix(alb, alb * vec3(.72, .5, .4), f * zone * uFace.x * step(.03, b.z));
    }
    if (uFace.y > .05 && kind < 13.) {
      float l0 = lines(b);
#ifdef DETAIL_BUMP
      vec3 bx = dFdx(b), by = dFdy(b), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1), hx = lines(b + bx) - l0, hy = lines(b + by) - l0; normal = normalize(abs(dt) * normal + sign(dt) * .0011 * uFace.y * (hx * r1 + hy * r2));
#endif
      alb *= 1. - vec3(.12, .2, .22) * l0 * uFace.y;
    }
  }
  if (kind > 13.) { // the lid: a shade deeper than the cheek, closing on one clean dark line
    vec3 e = vec3(X - uEye.x, b.yz - uEye.yz); float az = atan(e.x, max(e.z, .001)), el = atan(e.y, length(e.xz)), u = el - lidEdge(clamp(az, -1., 1.)); alb *= mix(vec3(.93, .8, .77), vec3(.96, .84, .8), light);
    float line = mix(.035, .085, uFace.z) * (.6 + .5 * smoothstep(-.6, .8, az)); alb = mix(vec3(.022, .012, .009), alb, smoothstep(line * .75, line * 1.35, u));
  }
`;
/** Stubble under hair, beard shadow and zinc. */
export const SCALP = /* glsl */`
  if (b.y > 1.5 && kind < 13.) {
    vec2 sp = vec2(atan(b.x, b.z + .02) * .11, b.y) * 900.; float g = 1., dotv = smoothstep(.38, .66, vn2(sp * vec2(.75, .5))), fine = 1. - smoothstep(.35, 1.1, fwidth(sp.y)), n2 = vn2(vec2(atan(b.x, b.z + .02) * 55., b.y * 300.));
    float line = b.y - hairline(b), up = smoothstep(1.59, 1.712, b.y), den = mix(uScalp.y, uScalp.x, smoothstep(1.7, 1.75, b.y)); den *= mix(up * 1.42, 1., smoothstep(.7, .95, uScalp.y)); // clippers: skin at the ear, full by the top
    float m = smoothstep(-.008, .01, line + (n2 - .5) * .006) * den; m *= 1. - smoothstep(.1085, .1125, X) * smoothstep(-.036, -.03, b.z) * smoothstep(.036, .03, b.z) * smoothstep(1.7, 1.692, b.y);
    if (uScalp.z > .5) m *= 1. - aastep(0., .0019 - abs(b.y - 1.722 - .16 * (b.z - .02))) * step(b.z, .055) * step(-.05, b.z) * step(.05, b.x);
    // Up close stubble is dots; from further off it settles into an even tone of the same weight.
    float tex = mix(1., mix(.86, 1.14, dotv * step(.25, g)), fine); alb = mix(alb, mix(alb * .5, uHair * .8, .75), clamp(m * tex, 0., 1.) * .92); rgh = mix(rgh, .7, m);
    float bd = smoothstep(1.6, 1.578, b.y - .5 * max(0., X - .045)) * smoothstep(1.505, 1.53, b.y + b.z * .3) * smoothstep(-.005, .02, b.z), mo = smoothstep(.036, .026, X) * smoothstep(1.579, 1.582, b.y) * smoothstep(1.599, 1.592, b.y) * step(.085, b.z);
    bd = max(bd * (1. - .85 * smoothstep(.014, .006, length(vec2(X * .5, b.y - 1.5715)))), mo) * (1. - vPaint.x) * uScalp.w; alb = mix(alb, mix(alb * vec3(.6, .62, .66), uHair, .5), clamp(bd * mix(.62, .4 + .75 * dotv * step(.3, g), fine), 0., 1.) * .85);
    if (uZinc.x > .5) { float z = smoothstep(.0, .003, .0062 - abs(b.y - 1.6235 - 1.5 * max(0., X - .012) * X) + .0015 * n2) * step(X, .062) * step(.05, b.z); alb = mix(alb, vec3(.9, .91, .87), z * .95); rgh = mix(rgh, .7, z); }
  }
`;
/** Eyeball: bind space turns with the eye, view space keeps the catchlight where the light would be. */
export const EYEBALL = /* glsl */`
  vec3 e = vec3(abs(vBind.x) - uEye.x, vBind.yz - uEye.yz); float R = uEye.w, r = length(e.xy) / R, an = atan(e.y, e.x), front = step(0., e.z), ir = .6, pu = .27, w = fwidth(r) + .01;
  float fib = vn2(vec2(an * 8., r * 7.)) * .6 + vn2(vec2(an * 22., r * 3.)) * .4; vec3 ic = uIris * 1.25 + .012; ic *= .8 + .55 * fib * smoothstep(pu, .42, r); ic *= mix(1.7, .62, smoothstep(-.45, .4, e.y / R)); // glow pooled at the bottom, shade under the lid
  ic = mix(ic, ic * 1.5 + uIris.grb * .1, smoothstep(.37, pu, r)); ic *= 1. - .85 * smoothstep(ir * .8, ir * .99, r);
  vec3 white = mix(vec3(.76, .735, .71), vec3(.7, .5, .45), smoothstep(.62, 1.02, r) * .55); vec3 c = mix(ic, vec3(.003), 1. - smoothstep(pu - w, pu + w, r)); alb = mix(white, c, front * (1. - smoothstep(ir - w, ir + w, r))) * mix(.5, 1., smoothstep(.0, .75, ao)); ao = mix(ao, 1., .75); rgh = .16; gSpec = .35;
  float cl = dot(normal, normalize(vec3(-.3, .3, .9))), cl2 = dot(normal, normalize(vec3(.3, -.34, .88))); gEmit = vec3(1.) * smoothstep(.988, .9905, cl) + uIris * .5 * smoothstep(.978, .992, cl2) * step(r, ir);
`;
/** Strand hair. paint = (clump, along, across); under a quarter the clump channel is a fading edge. vBind carries the strand direction. */
export const HAIR = /* glsl */`
  gHair = 1.; float t = vPaint.y, id = clamp((vPaint.x - .25) / .75, 0., 1.), cov = clamp(vPaint.x * 4., 0., 1.); vec3 T = normalize(vBind + 1e-5), S = normalize(cross(T, normalize(vBN)) + 1e-5); float busy = 1. - smoothstep(.0009, .0034, length(fwidth(vRest)));
  float s0 = mix(.5, wisps(vRest, T, S, 13., 2.2), busy), s1 = wisps(vRest, T, S, 4.6, 1.1); if (cov < .97 && s0 * .5 + s1 * .4 + h21(floor(gl_FragCoord.xy)) * .1 > cov * 1.1 + .06) discard;
  float s = clamp((s0 * .55 + s1 * .45 - .5) * 1.25 + .5, 0., 1.); normal = normalize(normal + normalize(cross(vStrand, normal) + 1e-5) * (s0 - .5) * .5 * busy);
  bool isHair = vMat < 1.5; alb = isHair ? mix(alb, uTip, smoothstep(.42, .85, t + (s - .5) * .25)) : alb; alb *= mix(.93, 1.05, smoothstep(0., .4, t)) * (.68 + .64 * s) * (.96 + .08 * fract(id * 7.7)); gStrandS = s; rgh = .78; gSpec = .3;
`;
/** Coils: matte, soft edged. vBind is position, paint = (edge, depth, variation). */
export const COIL = /* glsl */`
  float h = bumpBy(normal, suv * 14. + .1 * vn2(suv * 34.), 10., .0016), h2 = det(suv * 27. + .4, 10.); if (vPaint.x < .97 && h2 * .6 + h21(floor(gl_FragCoord.xy)) * .35 > vPaint.x * 1.2) discard;
  float nvC = saturate(dot(normalize(vNormal), normalize(vViewPosition))); if (nvC < .3 * h2) discard; // ragged outline
  alb = mix(alb, uTip, smoothstep(.45, .9, vPaint.y + (h - .5) * .3)); alb *= mix(.6, 1.14, h * .65 + h2 * .35) * (.8 + .4 * vPaint.z) * mix(.7, 1.05, vPaint.y); rgh = .92; gSpec = .3; gFuzz = 1.1; gCoil = 1.;
`;
/** Two shifted highlights along the strand: a tight pale one and a broad one in the hair's own colour. */
export const HAIR_LIGHT = /* glsl */`
  if ( gHair > .5 ) { vec3 hv = normalize( directLight.direction + geometryViewDir ), sn = normalize( vNormal ), T1 = normalize( gStrand + sn * ( .1 + .3 * ( gStrandS - .5 ) ) ), T2 = normalize( gStrand + sn * ( -.16 + .5 * ( gStrandS - .5 ) ) );
    float a1 = dot( T1, hv ), a2 = dot( T2, hv ), lit = smoothstep( -.15, .5, dot( sn, directLight.direction ) ); vec3 dc = material.diffuseColor;
    reflectedLight.directSpecular += directLight.color * lit * ( pow( max( 0., 1. - a1 * a1 ), 44. ) * ( .012 + .09 * dc ) + pow( max( 0., 1. - a2 * a2 ), 10. ) * dc * .3 ); }
`;
export const HAIR_GLOBALS = 'float gStrandS = .5, gCoil = 0.;';
void MAT;
