// How the stands are painted: the same faces, hair and cloth as the players, told in far fewer words.
import { MAT } from './rig.ts';
import { EYE0, HEAD_ZONES } from './skin.ts';
import { CLOTH_UV, FOLD_PARS } from './folds.ts';

/** Texels a person takes in the table that changes every frame (16 bones of 3, then one of moods) and in the one that does not. */
export const MOVE = 49, WEAR = 8;
export const CROWD_VERT = /* glsl */`
uniform highp sampler2D uMove, uWear; attribute vec3 aBind; attribute vec4 aBone, aBoneW, aWhat;
varying vec3 vB; varying vec4 vWhat; flat varying int vWho; flat varying vec4 vMood;
mat4 crowdBones(int who) { vec4 r0 = vec4(0.), r1 = vec4(0.), r2 = vec4(0.); for (int k = 0; k < 4; k++) { float w = aBoneW[k]; if (w > 0.) { int b = int(aBone[k] + .5) * 3; r0 += texelFetch(uMove, ivec2(b, who), 0) * w; r1 += texelFetch(uMove, ivec2(b + 1, who), 0) * w; r2 += texelFetch(uMove, ivec2(b + 2, who), 0) * w; } } return mat4(r0.x, r1.x, r2.x, 0., r0.y, r1.y, r2.y, 0., r0.z, r1.z, r2.z, 0., r0.w, r1.w, r2.w, 1.); }
`;
export const CROWD_POS = /* glsl */`
vec3 transformed = position; { int who = int(getIndirectIndex(gl_DrawID) + .5); vWho = who; vB = aBind; vWhat = aWhat; vMood = texelFetch(uMove, ivec2(48, who), 0); float hold = texelFetch(uWear, ivec2(5, who), 0).w, is = floor(aWhat.z * 3.19 + .5);
  bool prop = dot(aBind, aBind) < 1e-6 && (abs(aWhat.x - ${MAT.lens}.) < .5 || abs(aWhat.x - ${MAT.china}.) < .5); transformed = (crowdBones(who) * vec4(transformed, 1.)).xyz; if (prop && abs(is - hold) > .5) transformed = vec3(0., .3, 0.); }
`;
export const CROWD_NOR = /* glsl */`vec3 objectNormal = mat3(crowdBones(int(getIndirectIndex(gl_DrawID) + .5))) * normal;`;

export const CROWD_FRAG = /* glsl */`
uniform highp sampler2D uWear; varying vec3 vB; varying vec4 vWhat; flat varying int vWho; flat varying vec4 vMood; float gRough = .8; vec3 gGlow = vec3(0.);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn2(vec2 p) { vec2 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q); return mix(mix(h21(i), h21(i + vec2(1, 0)), q.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), q.x), q.y); }
${HEAD_ZONES}${CLOTH_UV}${FOLD_PARS}
vec4 wear(int k) { return texelFetch(uWear, ivec2(k, vWho), 0); }
/** Face: lids, brows, lips, hair and beard, each no finer than the pixel it lands on. */
vec3 face(vec3 c, vec3 b, vec3 hair, float light) {
  float X = abs(b.x), w = clamp(fwidth(b.y) * .8, .0004, .006), ear = inEar(b); vec4 h = wear(4); vec3 deep = mix(vec3(.62, .54, .54), vec3(.74, .58, .54), light);
  float front = smoothstep(.06, .1, b.z), sock = smoothstep(.026, .011, length(vec2(X - ${EYE0[0]}, (b.y - ${EYE0[1]}) * 1.25))) * front, hol = smoothstep(.032, .0, length(vec2(X - .06, (b.y - 1.63 - .5 * (X - .06)) * 1.8))) * step(.02, b.z), nose = smoothstep(.007, .0, abs(X - .016)) * smoothstep(1.65, 1.664, b.y) * smoothstep(1.7, 1.685, b.y) * front, under = smoothstep(1.585, 1.555, b.y - .12 * X);
  c *= mix(vec3(1.), deep, clamp(.75 * sock + .5 * hol + .42 * nose + .7 * under + .3 * smoothstep(.02, .0, X) * smoothstep(.007 + w, .0, abs(b.y - 1.6005)) * front, 0., 1.)); c *= mix(vec3(1.), vec3(1.07, .86, .82), smoothstep(.034, .008, length(vec2(X - .046, b.y - 1.655))) * front * .7);
  c *= 1. - .4 * smoothstep(.007 + w, .003, length(vec2(X - .0085, b.y - 1.6445))) * step(.13, b.z);
  // Lips, and the dark of an open mouth when there is something to shout about.
  float open = vMood.x, ly = b.y - 1.6166, lipM = smoothstep(1.15, .75, length(vec2(X / .0265, (ly + .0015 + .003 * open) / (.0098 + .004 * open)))) * step(.1, b.z), gapH = .0011 + .0115 * open, gap = smoothstep(1. + w / gapH, 1. - w / gapH, length(vec2(X / (.024 - .005 * open), (ly + .006 * open) / gapH))) * step(.1, b.z) * min(1., .55 + gapH / w * .4 + open);
  c = mix(c, c * mix(vec3(.82, .56, .56), vec3(.86, .5, .48), light), lipM * .85); vec3 dark = mix(vec3(.045, .014, .012), vec3(.62, .59, .53), open * smoothstep(.0035, .006, ly + .006 * open + .002)); c = mix(c, dark, gap);
  { vec3 z = beardZone(b); float g = max(max(z.x, z.y), z.z) * (1. - lipM), k = wear(1).w; c = mix(c, mix(c * .5, hair * .8, .7 * k), g * k * .92); }
  { float t = (X - .0115) / .0455, yc = 1.7108 + .0068 * sin(clamp(t, 0., 1.15) * 2.35) + .003 * vMood.x, m = smoothstep(.0042 + w, .0015, abs(b.y - yc) * mix(1., 1.7, clamp(t, 0., 1.))) * smoothstep(-.1, .1, t) * smoothstep(1.12, .85, t) * front; c = mix(c, mix(hair, vec3(.02, .014, .01), .45), m * h.w); }
  { float d = length(vec3(X, b.yz) - vec3(${EYE0.join(', ')})) * 62.9; c = mix(c, vec3(.03, .018, .014), smoothstep(1.22, 1.08, d) * step(X, .052) * smoothstep(-.003, .001, b.y - ${EYE0[1]}) * .85); }
  float line = b.y - hairline(b) + (vn2(b.xy * 300.) - .5) * .004, sc = smoothstep(-.006 - w, .004 + w, line) * (1. - ear) * h.z; return mix(c, hair * .75, sc);
}
void person(inout vec3 alb, inout vec3 n) {
  int m = int(vWhat.x + .5); vec3 b = vB; vec4 sk = wear(0), top = wear(1), acc = wear(2), leg = wear(3), hr = wear(6); vec3 hair = hr.rgb; float ao = vWhat.y, w = fwidth(b.x) + fwidth(b.y) + fwidth(b.z), nearby = smoothstep(.012, .004, w); alb = vec3(.1);
  if (m == ${MAT.skin}) { alb = sk.rgb; alb *= mix(vec3(1.), vec3(1.05, .78, .74), vWhat.w * .6); if (b.y > 1.545 && abs(b.x) < .12) alb = face(alb, b, hair, sk.w); gRough = .56; }
  else if (m == ${MAT.eye}) { float r = length(b.xy), e = clamp(fwidth(r), .01, .3), on = step(0., b.z); vec3 ir = wear(7).rgb; alb = mix(vec3(.5, .47, .44), mix(ir * mix(1.3, .5, smoothstep(-.3, .3, b.y)), vec3(.006), smoothstep(.17 + e, .17 - e, r)), smoothstep(.4 + e, .4 - e, r) * on) * mix(.25, 1., smoothstep(.45, .1, b.y)); gGlow = vec3(.5) * smoothstep(.13 + e * .5, .05, length(b.xy - vec2(-.13, .12))) * on * smoothstep(.35, .1, e); gRough = .2; }
  else if (m == ${MAT.hair} || m == ${MAT.strand} || m == ${MAT.brow} || m == ${MAT.coil}) { float s = vn2(vec2(atan(b.x, b.z - .02) * 26., b.y * 14.)) * .6 + vn2(vec2(atan(b.x, b.z - .02) * 70., b.y * 24.)) * .4; alb = hair * mix(1., .55 + .9 * s, nearby); gRough = .62; }
  else if (m >= ${MAT.top} && m <= ${MAT.inner} || m == ${MAT.sleeve}) {
    alb = m == ${MAT.inner} ? vec3(.62, .6, .55) : m == ${MAT.top} || m == ${MAT.sleeve} && acc.w < 2.5 ? top.rgb : m == ${MAT.top} || m == ${MAT.topRib} ? top.rgb * .82 : acc.rgb;
    if (m != ${MAT.inner} && acc.w > .5 && acc.w < 1.5) alb = mix(alb, acc.rgb, smoothstep(-.02, .02, abs(fract(b.y * 6.5) - .5) - .25)); // hoops
    if (m == ${MAT.top} && acc.w > 1.5 && acc.w < 2.5) alb = mix(alb, acc.rgb, smoothstep(.004, -.004, abs(b.y - 1.27) - .045)); // one band
    if (m != ${MAT.inner} && acc.w > 3.5) { vec2 q = abs(fract(b.xy * 9.) - .5); alb = mix(alb, acc.rgb, .5 * (step(.3, q.x) + step(.3, q.y)) * smoothstep(.03, .01, w)); } // bush shirt
    if (nearby > 0.) { vec2 uv = m == ${MAT.sleeve} ? clothUV(b, 42.) : vec2(clothUV(b, 8.).x, b.y); float f = folds(n, uv, m == ${MAT.sleeve} ? 42. : 8., b, .3 * nearby); alb *= 1. - .14 * clamp(-f, 0., 1.) * nearby; }
    gRough = .85; alb *= .94 + .1 * vn2(b.xy * 60.) * nearby;
  } else if (m == ${MAT.zip} || m == ${MAT.metal}) alb = vec3(.3);
  else if (m >= ${MAT.bottom} && m <= ${MAT.legging}) { alb = leg.rgb * (m == ${MAT.bottom} ? 1. : .8); float den = leg.w; alb *= mix(1., .8 + .55 * smoothstep(.09, .02, abs(abs(b.x) - .12)) * smoothstep(.0, .06, b.z), den); if (nearby > 0.) { float f = folds(n, clothUV(b, 16.), 16., b, .4 * nearby); alb *= 1. - .14 * clamp(-f, 0., 1.) * nearby; } gRough = .88; }
  else if (m == ${MAT.sock} || m == ${MAT.sock2}) alb = vec3(.6, .59, .56);
  else if (m >= ${MAT.shoe} && m <= ${MAT.lace}) alb = m == ${MAT.shoe} ? wear(7).www * vec3(.95, .97, 1.) : m >= ${MAT.sole} ? vec3(.5, .49, .46) : acc.rgb * .6;
  else if (m == ${MAT.hat} || m == ${MAT.hat2}) alb = wear(5).rgb * (m == ${MAT.hat2} ? .7 : 1.) * (.9 + .2 * vn2(vec2(atan(b.x, b.z) * 40., b.y * 90.)) * nearby);
  else if (m == ${MAT.neck}) alb = mix(top.rgb, acc.rgb, step(.5, fract(b.y * 11. + b.x * 4.))) * 1.1;
  else if (m == ${MAT.lens}) { if (dot(b, b) < 1e-5) { alb = vec3(.02); gGlow = vec3(.16, .2, .24) * vWhat.w; } else alb = vec3(.03); gRough = .2; }
  else if (m == ${MAT.mouth} || m == ${MAT.teeth}) alb = sk.rgb * vec3(.2, .08, .07);
  else if (m == ${MAT.china}) alb = vec3(.62, .6, .55); else if (m == ${MAT.white}) alb = vec3(.7);
  else if (m == ${MAT.frame} || m == ${MAT.black}) alb = vec3(.025);
  alb *= mix(vec3(.3, .26, .25), vec3(1.), smoothstep(.0, .95, ao));
}
`;
