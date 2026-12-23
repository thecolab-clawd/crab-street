// Shader pieces for hair: fur shells, ribbons and braids. What each vertex carries is written at the top of tools/bake/groom.ts.
/** Two bytes back to a direction. */
export const VERT_DIR = /* glsl */`
vec3 strandDir(float v) { float hi = floor(v / 256.), lo = v - hi * 256.; vec2 e = (vec2(lo, hi) - 128.) / 127.; vec3 d = vec3(e, 1. - abs(e.x) - abs(e.y)); if (d.z < 0.) d.xy = (1. - abs(d.yx)) * vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.); return normalize(d); }
`;
export const HAIR_GLOBALS = 'float gStrandS = .5, gCoil = 0.; ';
export const HAIR_PARS = /* glsl */`
float h31(vec3 p) { p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.1), h31(p + 41.7)); }
/** Locks: broad strokes that run the way the hair grows, with finer ones inside them when near. c is from the middle of the head, n out of it. */
float locks(vec3 c, vec3 n, float near) { vec3 g = vGrow - n * dot(vGrow, n); g *= inversesqrt(max(dot(g, g), 1e-6)); float a = dot(c, cross(g, n)), l = dot(c, g); a += .002 * (vn2(vec2(l * 80., a * 60.)) - .5); return mix(.64, 1.2, smoothstep(.15, .85, vn2(vec2(a * 150., l * 17. + 7.)))) * mix(1., .78 + .44 * vn2(vec2(a * 460., l * 30.)), near); }
`;
/**
 * Shells. Each is a slice through the hair at height t: keep the pixels that fall inside a strand.
 * The lowest slices are a solid cap, so skin never glints through. The edge of the hair is drawn here from the same curve as the paint on the scalp (skin.ts), which carries on a few
 * millimetres past it: the hair thins out over its own colour. From further off everything inside the edge is simply solid; nothing is dithered, because at portrait size a dither is all you see.
 */
export const FUR = /* glsl */`
  if (vMat > 45.5 && uScalp.z > .5 && vBind.x > .05 && vBind.z > .02 && vBind.z < .115 && abs(vBind.y - 1.738 - .2 * (vBind.z - .07)) < .0014) discard; // the shaved line
  gHair = 1.; float t = vPaint.y * .973, in0 = vBind.y - hairline(vBind) + (vn2(vBind.xz * 160.) - .5) * .004, den = vMat < 45.5 ? smoothstep(.12, .7, beardDen(vBind)) : vPaint.x * 1.02 * smoothstep(-.004, .008, in0) * (1. - inEar(vBind)), cu = vPaint.z; vec3 N0 = normalize(vBN), q = vBind; float px = length(fwidth(vBind)), away = smoothstep(.0015, .0026, length(fwidth(vViewPosition.xy))) /* by distance alone: measured on the surface it would change across one head */;
  float cell = cu < .2 ? .00095 : cu < .5 ? .0014 : cu < .8 ? .0034 : .0026, tone = 1., tuft = 1.; cell *= exp2(clamp(ceil(log2(px * 1.05 / cell)), 0., 5.)); // never finer than the pixels: coarser strands from further off, not noise
  if (cu > .2) { // strands gather into clumps, and curls wind round their own centre on the way up
    float cs = cu < .5 ? .0075 : cu < .8 ? .0105 : .006; vec3 c = floor(q / cs), o = (c + .5 + (h33(c) - .5) * .7) * cs - q; o -= N0 * dot(o, N0); float dome = clamp(1. - 2.2 * dot(o, o) / (cs * cs), 0., 1.), lump = away * step(45.5, vMat); tuft = h31(c + 3.);
    tone = mix(.8 + .4 * tuft, (.88 + .2 * tuft) * mix(cu < .5 ? .86 : .68, 1.08, dome), lump); tuft = 1. - lump * (1. - dome) * (cu < .5 ? .3 : .5); /* from further off a clump stands for its strands: a soft lumpy outline, not a helmet and not noise */ float gather = cu < .5 ? .5 * t : .34 * t; q += o * gather;
    if (cu > .5) { vec3 a1 = normalize(cross(N0, vec3(.3, .2, 1.))), a2 = cross(N0, a1); float ph = h31(c) * 6.28 + t * (cu < .8 ? 7.5 : 12.); q += (a1 * cos(ph) + a2 * sin(ph)) * cell * (cu < .8 ? .85 : .6) * smoothstep(0., .25, t); }
  }
  // Straight and wavy hair lies in locks that run the way it grows: the same strokes the ribbons carry, so a crop, a fade and a parting belong to one set of people.
  if (cu < .55) { tone = mix(tone, locks(q - vec3(0., 1.7, .03), N0, 1. - away), .9); }
  vec3 ce = floor(q / cell), o = fract(q / cell) - .5 - (h33(ce) - .5) * .55; o -= N0 * dot(o, N0); float id = h31(ce + 7.), reach = mix(.62, 1., id), rad = mix(cu > .55 ? .56 : .64, cu > .55 ? .2 : .34, t / reach), far = away * step(45.5, vMat); /* a beard is short enough to keep its strands */
  float solid = smoothstep(rad + .1, rad - .1, length(o)) * step(t, reach);
  if (den < .5 + (h31(ce + 23.) - .5) * .3 * (1. - far) || t > .1 + smoothstep(.45, 1., den) * (vMat < 45.5 ? 1. : .25 + .75 * smoothstep(.002, .02, in0)) /* shorter towards the edge */ || (t > (cu < .55 && vMat > 45.5 ? .66 : .37) && (far > .1 + .8 * id /* strand by strand, or the change shows as a line across the head */ ? t > tuft : solid < .5))) discard;
  float s = mix(id, .5, vMat < 45.5 ? .72 : max(.55, max(far * .85, t < .37 ? .7 : 0.))); alb = mix(alb, uTip, smoothstep(cu < .55 ? .2 : .45, cu < .55 ? .7 : .85, t + (s - .5) * .2) * step(.2, cu) * step(vMat, ${46.5}) * step(45.5, vMat)); alb *= mix(.62, 1., smoothstep(.45, .95, den)) * (.6 + .8 * s) * (cu < .2 ? 1. : mix(cu < .55 ? .84 : .68, cu < .55 ? 1.14 : 1.3, smoothstep(0., .9, t))) * mix(1., tone, .7); gStrandS = s; rgh = .7; gSpec = mix(.12, .42, t) * (cu < .2 ? .4 : 1.) * (vMat < 45.5 ? .35 : 1.); ao = mix(ao, 1., .3);
`;
/** Ribbons: strands drawn along the strip, thinning at its edges and tip. */
export const HAIR = /* glsl */`
  gHair = 1.; float flatten = .8 * smoothstep(.0006, .0016, length(fwidth(vViewPosition.xy))) /* from further off locks close up into one head of hair, not scales */, t = vPaint.y, id = vBind.z * 37., x = vBind.x, al = vBind.y, w = fwidth(x) * 14. + 1e-4, busy = 1. - smoothstep(.35, 1.3, w);
  float s0 = vn2(vec2(x * 15. + id * 9., al * 14. + id)), s1 = vn2(vec2(x * 42. + id * 5., al * 22. + id * 3.)), s = mix(.5, s0 * .5 + s1 * .5, max(busy, .25)), ed = smoothstep(0., .3, 1. - abs(2. * x - 1.) - .78 * smoothstep(.42, 1., t + (s0 - .5) * .25)); // locks end in a point, not a cut
  float cov = ed * smoothstep(1.05, .5, t + (s0 - .5) * .45) * 1.35 + (s - .5) * .9 * (1. - ed * .5); if (cov < .38) discard;
  s = clamp((s - .5) * 1.5 + .5, 0., 1.); alb = mix(alb, uTip, smoothstep(.4, .85, t + (s - .5) * .25)); alb *= (.62 + .7 * s) * mix(.76, 1.08, mix(vPaint.z, .55, flatten)) * mix(mix(.8, 1.05, smoothstep(0., .4, t)), 1., flatten); gStrandS = s; rgh = .72; gSpec = .3; ao = mix(ao, 1., flatten);
  // Short locks lie on a head: they take its roundness and one set of strokes across them all, or every ribbon shows as a scale.
  if (vHead.w > .01) { vec3 rn = vRound * inversesqrt(max(dot(vRound, vRound), 1e-8)), hn = vHead.xyz * inversesqrt(max(dot(vHead.xyz, vHead.xyz), 1e-8)); normal = normalize(mix(normal, rn, .8 * vHead.w) + vec3(0., 0., 1e-4)); vec3 plain = mix(uHair, uTip, smoothstep(.55, 1., t) * .5) * locks(vHead.xyz, hn, busy) * mix(.92, 1.05, vPaint.z); alb = mix(alb, plain, .8 * vHead.w); }
`;
/** Braids (0), two-strand twists (.5) and locs (1): the weave is a height field round the tube. */
export const COIL = /* glsl */`
  float k = vPaint.x, a = vBind.x * 6.2832, al = vBind.y, id = vBind.z, h = 0., px = fwidth(al);
  if (k < .25) { float p = al * 105. + id * 5., u = abs(sin(a)) , v = fract(p + u * .55), v2 = fract(p + .5 + u * .55); h = max(sin(3.1416 * v) * step(0., cos(a)), sin(3.1416 * v2) * step(cos(a), 0.)); h = pow(max(h, 0.), .6) * (.8 + .2 * u); }
  else if (k < .75) { float p = al * 420. + a * 1. + id * 6.; h = pow(abs(sin(p * .5)), .7); } else { h = .45 + .35 * vn2(vec2(a * 2., al * 210. + id * 50.)) + .3 * vn2(vec2(a * 5., al * 640. + id * 9.)); }
  float near2 = 1. - smoothstep(.0012, .005, px), fine = vn2(vec2(a * 9. + h * 3., al * (k > .75 ? 900. : 1900.))); h = mix(.62, h, near2);
#ifdef DETAIL_BUMP
  vec3 bx = dFdx(-vViewPosition), by = dFdy(-vViewPosition), r1 = cross(by, normal), r2 = cross(normal, bx); float dt = dot(bx, r1); if (abs(dt) > 1e-14) normal = normalize(abs(dt) * normal - sign(dt) * .0016 * near2 * (dFdx(h) * r1 + dFdy(h) * r2));
#endif
  gHair = 1.; gStrandS = fine; alb = mix(alb, uTip, smoothstep(.5, .9, vPaint.y)); alb *= mix(.3, 1.15, h) * (.8 + .4 * fine) * (.75 + .5 * vPaint.z); rgh = .85; gSpec = .3; gCoil = .5; ao *= mix(.6, 1., h);
`;
/** Two shifted highlights along the strand: a tight pale one and a broad one in the hair's own colour. */
export const HAIR_LIGHT = /* glsl */`
  if ( gHair > .5 ) { vec3 hv = normalize( directLight.direction + geometryViewDir ), sn = normalize( vNormal ), T1 = normalize( gStrand + sn * ( .1 + .3 * ( gStrandS - .5 ) ) ), T2 = normalize( gStrand + sn * ( -.16 + .5 * ( gStrandS - .5 ) ) );
    float a1 = dot( T1, hv ), a2 = dot( T2, hv ), lit = smoothstep( -.15, .5, dot( sn, directLight.direction ) ) * gSpec * 3.; vec3 dc = material.diffuseColor;
    reflectedLight.directSpecular += directLight.color * lit * ( pow( max( 0., 1. - a1 * a1 ), 60. ) * ( .02 + .12 * dc ) + pow( max( 0., 1. - a2 * a2 ), 9. ) * ( dc * .55 + .004 ) ); }
`;
