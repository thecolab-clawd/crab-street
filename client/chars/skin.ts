// Shader pieces for living skin: face colour zones, pores, brows, beard shadow, clipped hair, eyes, lashes, mouth.
// Everything is drawn in the space of the shared body (vBind: metres, athletic male, as modelled), so it lands in the same place on every face.
/** Landmarks of the shared head, measured on the bake's reference body (tools/bake/README.md lists them). */
export const EYE0: [number, number, number] = [0.0318, 1.6946, 0.1336];
export const EYE_K: [number, number, number, number] = [0.395, 0.155, 0, 0]; // iris and pupil against the eyeball; last: 1 for Clawd's

/** Hairline, ears and beard ground, shared with the faces in the stands. */
export const HEAD_ZONES = /* glsl */`
/** Height of the hair edge round the head. */
float hairline(vec3 b) {
  float X = abs(b.x), front = 1.7665 - 2.6 * X * X - .006 * smoothstep(.012, .0, X), side = mix(front, 1.718, smoothstep(.047, .07, X)); // temple corner
  float l = mix(side, 1.69, smoothstep(.1, .078, b.z) * smoothstep(.05, .066, X)); l = mix(l, 1.665, smoothstep(.07, .058, b.z) * smoothstep(.06, .07, X)); return mix(l, 1.6, smoothstep(.028, -.012, b.z));
}
/** The ear and the bowl of it: no hair there. */
float inEar(vec3 b) { float X = abs(b.x); return max(smoothstep(.0805, .0835, X) * step(b.y, 1.722) * step(-.005, b.z), smoothstep(.057, .06, X) * smoothstep(.026, .029, b.z) * smoothstep(.056, .053, b.z) * smoothstep(1.7, 1.694, b.y)) * step(1.64, b.y); }
/** Where a beard grows: x the cheeks and jaw, y the moustache, z the chin. */
vec3 beardZone(vec3 b) {
  float X = abs(b.x), edge = 1.622 + 1.15 * max(0., X - .03) - .3 * max(0., X - .068); // the cheek line climbs to the sideburn
  float jaw = smoothstep(edge + .004, edge - .012, b.y) * smoothstep(1.546, 1.574, b.y + .25 * (b.z - .09)) * smoothstep(.046, .062, b.z) * smoothstep(.031, .037, X + .6 * abs(b.y - 1.6) * step(b.y, 1.6));
  float mo = smoothstep(.041, .034, X) * smoothstep(1.6225, 1.6255, b.y - .1 * X + .02 * smoothstep(.0255, .032, X)) * smoothstep(1.6445, 1.6385, b.y + .28 * X) * step(.12, b.z);
  float ch = smoothstep(.036, .024, X) * smoothstep(1.603, 1.5975, b.y) * smoothstep(1.548, 1.566, b.y) * step(.1, b.z); return vec3(jaw, mo, ch);
}
`;
export const SKIN_PARS = /* glsl */`
uniform vec4 uFace, uBrow, uBeard, uEyeK, uLid; uniform vec3 uBrowCol; varying vec3 vStrand; vec3 gEmit = vec3(0.); float gSpec = 1., gWet = 0.;
const vec3 EY = vec3(${EYE0.join(', ')});
vec2 headUV(vec3 b) { return vec2(atan(b.x, b.z - .045) * .085, b.y); }
float soft(float a, float b, float v) { return smoothstep(a, b, v); }
/** Fine hairs combed along d: 0 between hairs, 1 on them. len is how long each is against its width. */
float hairs(vec2 p, vec2 d, float width, float len, float seed) {
  vec2 q = vec2(dot(p, vec2(-d.y, d.x)), dot(p, d)) / width; float a = 0.;
  for (int k = 0; k < 2; k++) { float c = floor(q.x + float(k) * .5), u = fract(q.x + float(k) * .5) - .5, r = h21(vec2(c, seed + float(k) * 9.)), v = q.y / len + r * 7., t = fract(v), n = h21(vec2(c + 31. * floor(v), seed + 3.)); a = max(a, (1. - smoothstep(.16, .42 , abs(u + (t - .5) * (n - .5) * 1.1))) * smoothstep(0., .12, t) * smoothstep(1., .55, t) * step(.12, n)); }
  return a;
}
/** Cut hair ends: one jittered speck a cell. */
float grains(vec2 p, float n) { float g = 0.; for (int k = 0; k < 2; k++) { vec2 q = p * n * (1. + float(k) * .37) + float(k) * 5.3, i = floor(q); vec2 o = fract(q) - .5 - (vec2(h21(i), h21(i + 9.)) - .5) * .6; g = max(g, smoothstep(.36, .14, length(o * vec2(1.3, .8)))); } return g; }
${HEAD_ZONES}/** How much of a grown beard there is here, for the kind he wears. */
float beardDen(vec3 b) { vec3 z = beardZone(b) * step(.8, uBeard.xyz); return max(max(z.x, z.y), z.z); }
/** A shaved man's shadow over the same ground: one patch with no edges, thin on the cheeks, none on the lips. */
float shadow(vec3 b) {
  float X = abs(b.x), edge = 1.624 + 1.05 * max(0., X - .03) - .3 * max(0., X - .068), n = (vn2(b.xy * 210.) - .5) * .008;
  float low = smoothstep(edge + .012, edge - .022, b.y + n) * smoothstep(1.526, 1.566, b.y + .25 * (b.z - .09)) * smoothstep(.04, .068, b.z), up = smoothstep(.042, .02, X) * smoothstep(1.6475, 1.633, b.y + .3 * X + n) * smoothstep(1.612, 1.622, b.y) * step(.11, b.z);
  vec2 lip = vec2(X / .031, (b.y - 1.6155) / .0115); return max(low, up) * smoothstep(.75, 1.45, length(lip)) * mix(1., .72, smoothstep(.006, .0, abs(X - .024)) * step(b.y, 1.61));
}
`;

/** Writes alb, rgh, normal, gSSS. uFace = (freckles, age, -, 1 for light skin .. 0 for dark). */
export const SKIN = /* glsl */`
  gSSS = 1.; vec3 b = vBind; float X = abs(b.x), light = uFace.w; bool onHead = b.y > 1.545 && X < .12; vec2 huv = onHead ? headUV(b) : suv;
  float near1 = 1. - smoothstep(.0006, .0022, fwidth(huv.y) + fwidth(huv.x)), pore = bumpBy(normal, huv * 58., 5., .00007 * near1, 20.); 
  float mott = vn2(huv * 38.) * .55 + vn2(huv * 120.) * .3 + vn2(huv * 11.) * .5; alb *= .955 + .07 * mott; alb = mix(alb, alb * vec3(1.035, .985, .955), smoothstep(.45, .9, vn2(huv * 24. + 9.)));
  { float l = dot(alb, vec3(.3, .59, .11)); alb = mix(vec3(l), alb, mix(.88, 1.02, light)) * mix(vec3(1.0, 1.0, 1.03), vec3(.8, .685, .625), light); } // the light in the game is warm already
  // Blood close to the surface: nose, cheeks, ears, knuckles, knees. On dark skin it reads as warmth and depth rather than pink.
  alb *= mix(vec3(1.), mix(vec3(1.1, .8, .74), vec3(1.05, .76, .72), light), vPaint.y * mix(.55, .8, light)); rgh = .52 + .1 * (pore - .5);
  if (onHead) {
    float e1 = length(vec2(X - EY.x, (b.y - EY.y) * 1.15)); // eye sockets: thinner, cooler skin, a little deeper below
    alb *= mix(vec3(1.), mix(vec3(.8, .74, .76), vec3(.9, .815, .82), light), smoothstep(.027, .012, e1) * step(.1, b.z) * (b.y < EY.y ? 1. : .8));
    // Form that survives flat light: the hollow under the cheekbone, the temple, the sides of the nose, the lip's shadow, the turn under the jaw.
    { float hol = smoothstep(.03, .0, length(vec2(X - .06, (b.y - 1.632 - .5 * (X - .06)) * 1.9))) * step(.03, b.z), tem = smoothstep(.022, .0, length(vec2((X - .07) * .8, (b.y - 1.722) * .7))) * step(.05, b.z), nos = smoothstep(.0055, .0, abs(X - .0155)) * smoothstep(1.652, 1.664, b.y) * smoothstep(1.702, 1.685, b.y) * step(.12, b.z), chin = smoothstep(.02, .004, X) * smoothstep(.0055, .0, abs(b.y - 1.6005)), jaw = smoothstep(1.582, 1.556, b.y - .12 * X) * smoothstep(.0, .05, b.z);
      alb *= mix(vec3(1.), mix(vec3(.74, .68, .66), vec3(.8, .69, .65), light), clamp(.62 * hol + .5 * tem + .42 * nos + .45 * chin + .55 * jaw, 0., 1.)); }
    alb *= mix(vec3(1.), vec3(1.0, 1.0, .965), smoothstep(1.725, 1.75, b.y)); alb *= mix(vec3(1.), vec3(.95, .97, .985), smoothstep(1.62, 1.58, b.y) * uBeard.w);
    rgh -= .1 * smoothstep(.026, .008, X) * step(1.63, b.y) * smoothstep(.13, .15, b.z) + .05 * smoothstep(1.72, 1.75, b.y); rgh += .06 * smoothstep(.03, .05, X) * smoothstep(1.68, 1.64, b.y);
    alb *= 1. - .3 * smoothstep(.0075, .0035, length(vec2(X - .0085, b.y - 1.6445))) * step(.145, b.z); // nostrils
    // Lips: redder and smoother, creased, dark where they meet.
    float lip = smoothstep(.12, .8, vPaint.x), crease = det(vec2(b.x * 30., b.y * 3.), 7.); vec3 lipc = mix(alb * vec3(.8, .54, .55), alb * vec3(.9, .5, .49), light); alb = mix(alb, lipc * (.88 + .2 * crease), lip * .82); rgh = mix(rgh, .42, lip); alb *= 1. - .62 * smoothstep(.0016, .0002, abs(b.y - 1.6166 - .05 * X * X * 20. * .1)) * lip * step(X, .0255);
    { float d = length(vec3(X, b.yz) - EY) * 62.9, rim = smoothstep(1.16, 1.06, d) * step(X, .052), up = smoothstep(-.0035, .0015, b.y - EY.y - .04 * (X - EY.x)); alb = mix(alb, vec3(.03, .018, .014), rim * up * mix(.72, .9, uFace.z)); alb = mix(alb, mix(alb, vec3(.55, .3, .27) * mix(.55, 1., light), .5), rim * (1. - up)); rgh = mix(rgh, .25, rim * (1. - up)); } // lash line above, wet rim below
    float seen = 1. - smoothstep(.0002, .00055, fwidth(b.y));
    if (uFace.x > .01) { float f = 0.; for (int k = 0; k < 2; k++) { vec2 p = huv * (k == 0 ? 300. : 520.) + float(k) * 17.; vec2 i = floor(p); float h = h21(i), rad = .1 + .24 * h21(i + 7.); f = max(f, step(.5, h) * smoothstep(rad, rad * .4, length(fract(p) - .5 - (vec2(h21(i + 3.), h21(i + 5.)) - .5) * .5)) * (.5 + .5 * h21(i + 11.))); }
      float zone = exp(-(b.y - 1.668) * (b.y - 1.668) * 2500.) * smoothstep(.078, .03, X) + .22 * smoothstep(1.725, 1.75, b.y); alb = mix(alb, alb * vec3(.7, .5, .4), f * min(1., zone) * uFace.x * step(.06, b.z)); }
    /* Brows: hairs that fan from upright by the nose to flat at the tail. */
    { float t = (X - .0115 + uBrow.w) / .0455, yc = 1.7108 + .0068 * sin(clamp(t, 0., 1.15) * 2.35) + uBrow.y * .0045 * sin(clamp(t, 0., 1.) * 3.14) - .0025 * smoothstep(.72, 1.05, t), h = (b.y - yc) / (.0043 * uBrow.x * mix(1., .34, smoothstep(.45, 1.05, t)) * mix(.85, 1., smoothstep(0., .15, t)));
      if (t > -.15 && t < 1.15 && abs(h) < 1.8 && b.z > .08) { float fan = mix(1.25, .12, smoothstep(0., .4, t)) - .35 * smoothstep(.55, 1., t) - .25 * h * smoothstep(.2, .6, t); vec2 d = vec2(cos(fan), sin(fan)), p = vec2(X, b.y); float m = smoothstep(1.45, .45, abs(h + .1)) * smoothstep(-.1, .14, t) * smoothstep(1.12, .8, t);
        float hr = max(hairs(p, d, .0007, 10., 1.), hairs(p + .3, d, .0006, 12., 5.) * .85), cov = mix(m * .7, clamp(hr * smoothstep(.0, .5, m) * .95 + m * .16, 0., 1.), seen) * uBrow.z; alb = mix(alb, uBrowCol, clamp(cov, 0., .96)); rgh = mix(rgh, .6, cov); } }
    float age = uFace.y; if (age > .3) alb *= 1. - .05 * age * smoothstep(.028, .02, e1) * step(b.y, EY.y);
  }
`;
/** Hair clipped to the skin, stubble and war paint: drawn, not modelled. uScalp = (top, sides, shaved line, -), uBeard = (jaw, moustache, chin, any man's shadow). */
export const CLIPPED = /* glsl */`
  if (onHead) {
    float ear = inEar(b), far = smoothstep(.00022, .0005, fwidth(b.y)), n2 = vn2(huv * 420.), line = b.y - hairline(b) + (n2 - .5) * .003 + (vn2(huv * 130.) - .5) * .004, edge = smoothstep(-.01, .006, line) * (1. - ear);
    float up = clamp((b.y - 1.655) / .095, -.6, 1.), den = uScalp.w > .5 ? mix(uScalp.y * smoothstep(-.25, .42, up + (b.z > .03 ? -.1 : 0.)), uScalp.x, smoothstep(.45, .95, up)) : mix(uScalp.y, uScalp.x, smoothstep(.5, .9, up)); float m = edge * den;
    if (uScalp.z > .5) m *= 1. - aastep(0., .0012 - abs(b.y - 1.738 - .2 * (b.z - .07))) * step(b.z, .115) * step(.02, b.z) * step(.05, b.x);
    float dots = grains(huv, 1500.), tone = clamp(smoothstep(0., .8, m) * mix(.8 + .35 * dots * (1. - m * .6), 1., far), 0., 1.); alb = mix(alb, mix(alb * vec3(.34, .34, .37), uHair * .66, smoothstep(.0, .8, m)), tone * .98); rgh = mix(rgh, .8, m); gSSS *= 1. - .85 * m; gSpec *= 1. - .7 * m;
    float bd = max(beardDen(b), shadow(b) * min(uBeard.x, min(uBeard.y, uBeard.z))), fine = mix(.78 + .45 * grains(huv + 5., 1250.), 1., far); bd *= (1. - smoothstep(.1, .5, vPaint.x)); alb = mix(alb, mix(alb * vec3(.46, .45, .47), uBrowCol, .62), clamp(bd * mix(.45, 1., bd * bd) * fine * 1.05, 0., .95)); gSpec *= 1. - .6 * bd; rgh = mix(rgh, .6, bd * .6);
    if (uZinc.x > .5) { float q = smoothstep(0., .003, .0055 - abs(b.y - 1.6695 - 1.2 * max(0., X - .012) * X) + .0015 * n2) * step(X, .056) * step(.08, b.z); alb = mix(alb, vec3(.9, .91, .87), q * .95); rgh = mix(rgh, .7, q); }
  }
`;
/** Eyeball. vBind is a unit sphere that turns with the eye; uLid = (gaze x, gaze y, upper lid, lower lid) keeps the shade of the lids still. */
export const EYEBALL = /* glsl */`
  vec3 e = vBind; float r = length(e.xy), an = atan(e.y, e.x), front = step(0., e.z), ir = uEyeK.x, pu = uEyeK.y, toon = uEyeK.w, w = fwidth(r) * .8 + .012;
  float fib = vn2(vec2(an * 9., r * 9.)) * .55 + vn2(vec2(an * 26., r * 4.)) * .45; vec3 ic = uIris * mix(1.45, 1.25, toon) + .004; ic *= .62 + .8 * fib * smoothstep(pu, ir * .75, r); ic *= mix(1.55, .6, smoothstep(-.45, .4, (e.y + uLid.y * .5) / (ir * 1.7)));
  ic = mix(ic, ic * 1.35 + uIris.grb * .12, smoothstep(ir * .62, pu, r)); ic *= 1. - .93 * smoothstep(ir * .72, ir * .97, r);
  float hy = e.y - uLid.y, hx = abs(e.x + uLid.x), vein = smoothstep(.62, .8, vn2(vec2(an * 14., r * 5.))) * smoothstep(.45, .8, r); vec3 white = mix(vec3(.47, .445, .42), vec3(.46, .31, .28), clamp(smoothstep(.5, .95, r) * .55 + vein * .12, 0., 1.));
  alb = mix(white, mix(ic, vec3(.002), 1. - smoothstep(pu - w, pu + w, r)), front * (1. - smoothstep(ir - w, ir + w, r)));
  // The lids throw a soft shadow on the ball and the corners fall away.
  float shade = mix(smoothstep(uLid.z + .1, uLid.z - .42, hy) * smoothstep(-uLid.w - .1, -uLid.w + .16, hy) * smoothstep(1.02, .5, hx), 1., toon); alb *= mix(.16, 1., shade); ao = mix(.35 + .65 * shade, 1., toon * .75); rgh = .12; gSpec = mix(.2, .4, shade);
  // One catchlight, high on the iris and always on it, as a photographer would place it; a soft answer from the ground opposite. Grows a little when the eye is only a few pixels, so it never winks out.
  float cr = .1 + min(.05, fwidth(r) * .3); vec2 look = vec2(e.x, e.y); gEmit = mix(vec3(.8) * (1. - .85 * smoothstep(.06, .26, fwidth(r))) * smoothstep(cr, cr * .55, length((look - vec2(-.13, .115)) * vec2(1., 1.1))) * front + uIris * .5 * smoothstep(.17, .05, length(look - vec2(.13, -.17))) * front, vec3(1.) * smoothstep(.988, .9905, dot(normal, normalize(vec3(-.3, .3, .9)))), toon) * mix(.75, 1., shade);
`;
/** Lash strips: paint = (along the lid, root to tip, upper). Curved hairs cut out of the strip, thinning towards the inner corner. */
export const LASH = /* glsl */`
  { float a = vPaint.x * 1.033, t = vPaint.y * 1.033, up = step(.5, vPaint.z), n = mix(24., 30., up) , s = a + t * (a - .45) * .22, c = floor(s * n), u = fract(s * n) - .5, h = h21(vec2(c, up)), len = mix(.38, .92, up) * (.62 + .38 * h) * smoothstep(-.02, .3, a) * mix(.75, 1., uFace.z), w = fwidth(s * n), blur = smoothstep(.35, .9, w);
    float hair = smoothstep(.46 * (1. - t * .75) + w * .5, .16 * (1. - t), abs(u + (h - .5) * .5 * t)), cov = max(mix(hair, .55 * (1. - t), blur) * step(t, mix(len, len * .6, blur)), step(t, .16) * up); if (cov < .35 + .3 * h21(floor(gl_FragCoord.xy))) discard; alb = mix(vec3(.012, .009, .008), uBrowCol * .5, .3 * (1. - up)); rgh = .5; gSpec = .3; ao = 1.; }
`;
export const MOUTH = /* glsl */`
  alb = mix(vec3(.23, .045, .042), vec3(.5, .15, .14), vPaint.x); rgh = .34; ao *= ao; gDark = mix(.4, .5, vPaint.x); gSpec = mix(.03, .3, vPaint.x);
`;
/** Teeth one by one: dark lines between, rounded corners, a little gum. vPaint = (way round the arch, gum to edge, lower jaw). */
export const TEETH = /* glsl */`
  { float s = vPaint.x * 60., low = step(.5, vPaint.z), g = 9., at = 0.; for (int k = 0; k < 7; k++) { g = min(g, abs(s - at)); at += low > .5 ? (k < 2 ? 5.6 : 7.) : (k == 0 ? 8.4 : k == 1 ? 6.6 : 7.4); }
    float h = vPaint.y, soft = fwidth(s) * .7; if (h > 1.02 - .2 * exp(-g / .55)) discard; if (low > .5 && s > 25.) discard;
    ao *= mix(1., .3, smoothstep(12., 27., s)); alb = mix(alb, alb * vec3(.93, .84, .7), smoothstep(8., 24., s) * .7 + .25 * (1. - h)); alb *= mix(.45, 1., smoothstep(.0, .5 + soft, g)); alb = mix(vec3(.42, .13, .12), alb, smoothstep(.2, .34, h + .1 * exp(-g / 1.2) * -1.));
    rgh = .24; }
`;
/** Vertex: blend the face, then keep lids and lashes outside the ball they slide over. */
export const VERT_FX_PARS = (n: number) => /* glsl */`
attribute vec2 aFx; uniform sampler2D uFxTex; uniform float uFx[${n}]; uniform vec3 uFxK; uniform vec4 uEyeC[2]; // uFxK = (head size, rows a block, mood of the depth pass)
vec3 fxAt(int block) { int s = int(aFx.x + .5); return texelFetch(uFxTex, ivec2(s & 1023, block * int(uFxK.y + .5) + (s >> 10)), 0).xyz; }
`;
export const VERT_FX_NOR = (n: number) => /* glsl */`
  if (aFx.x > .5) for (int i = 0; i < ${n}; i++) if (uFx[i] > .004) objectNormal += uFx[i] * fxAt(i * 2 + 1);
`;
export const VERT_FX_POS = (n: number, lash: number) => /* glsl */`
  if (aFx.x > .5) {
    vec3 mv = vec3(0.); for (int i = 0; i < ${n}; i++) if (uFx[i] > .004) mv += uFx[i] * fxAt(i * 2); transformed += mv * .01 * uFxK.x;
    vec4 ec = uEyeC[transformed.x > 0. ? 0 : 1]; vec3 off = transformed - ec.xyz; float ed = length(off), least = ec.w * (aMat.x > ${lash - 0.5} && aMat.x < ${lash + 0.5} ? 1.05 : 1.035); if (ed < least && ed > ec.w * .5) transformed = ec.xyz + off * (least / ed);
  }
`;
