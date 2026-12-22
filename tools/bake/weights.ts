// Skin weights as functions of bind-pose position, so skin and every garment over it bend identically.
import { abs, bump, clamp, len, lerp, sstep, exp } from './sdf.ts';
import { arm, cranium, mouthLine, torso, MOUTH_W, MOUTH_Y } from './body.ts';
import { B, EYE, EYE_R } from '../../client/chars/rig.ts';
export type W = [number, number][];
const R2 = Math.SQRT1_2;
/** Splits weight down a chain: each cut hands the remainder to the next bone. */
const chain = (out: W, w: number, bones: number[], cuts: number[]) => { let left = w; cuts.forEach((c, i) => { out.push([bones[i], left * (1 - c)]); left *= c; }); out.push([bones[bones.length - 1], left]); };

export const armness = (x: number, y: number, z: number) => { const X = abs(x); if (X < 0.07) return 0; return sstep(-0.035, 0.03, torso(X, y, z) - arm(X, y, z)); };
export const legBlend = (x: number, y: number, z: number) => sstep(0.965, 0.835, y + 0.3 * z + 0.12 * (0.1 - abs(x)));

export const bodyW = (x: number, y: number, z: number): W => {
  const out: W = [], X = abs(x), s = x >= 0 ? 'L' : 'R', an = armness(x, y, z);
  if (an > 0) {
    const a = ((X - 0.178) - (y - 1.372)) * R2, up = sstep(-0.05, 0.055, a);
    const h = a - 0.4975, n = -((X - 0.53) + (y - 1.02)) * R2, w = z;
    out.push([B['clav' + s], an * (1 - up) * 0.75], [B.chest, an * (1 - up) * 0.25]);
    const reach = an * up;
    if (h < 0.012) chain(out, reach, [B['uarm' + s], B['farm' + s], B['hand' + s]], [sstep(0.215, 0.297, a - 0.25 * (z + 0.02)), sstep(-0.024, 0.02, h)]);
    else {
      // Thumb first (it sits off to the +z side), then fingers split between index and the other three.
      const th = sstep(0.004, 0.026, w - 0.03 - Math.max(0, 0.05 - h) * 0.25) * sstep(0.012, 0.045, h) * sstep(0.118, 0.1, h) * (h > 0.085 ? sstep(0.046, 0.052, w) : 1);
      out.push([B['thumb' + s], reach * th]);
      const rest = reach * (1 - th), ix = sstep(0.0205, 0.0255, w), k = sstep(0.088, 0.112, h), m = sstep(0.133, 0.151, h + 0.2 * n);
      out.push([B['hand' + s], rest * (1 - k)]);
      out.push([B['idx1' + s], rest * k * ix * (1 - m)], [B['idx2' + s], rest * k * ix * m], [B['fin1' + s], rest * k * (1 - ix) * (1 - m)], [B['fin2' + s], rest * k * (1 - ix) * m]);
    }
  }
  const t = 1 - an; if (t <= 0) return out;
  const lg = y < 1.0 ? legBlend(x, y, z) : 0;
  if (lg > 0) {
    const share = sstep(-1, 1, X / lerp(0.003, 0.045, sstep(0.79, 0.87, y))), cuts = [sstep(0.548, 0.452, y - 0.25 * (z - 0.01)), sstep(0.145, 0.085, y + 0.12 * Math.max(0, -z - 0.03)), sstep(0.074, 0.112, z)];
    const o = s === 'L' ? 'R' : 'L';
    for (const [q, w] of [[s, share], [o, 1 - share]] as const) if (w > 0.002) chain(out, t * lg * w, [B['thigh' + q], B['shin' + q], B['foot' + q], B['toe' + q]], cuts);
  }
  const c = t * (1 - lg); if (c <= 0) return out;
  const cl = sstep(0.05, 0.14, X) * sstep(1.29, 1.37, y) * 0.55;
  const hw = y > 1.4 ? Math.max(sstep(1.485, 1.545, y + 0.5 * z), cranium(X, y, z) < 0.012 && y > 1.57 ? 1 : 0) : 0;
  const tmp: W = []; chain(tmp, c, [B.hips, B.spine, B.chest, B.neck, B.head], [sstep(0.955, 1.075, y), sstep(1.075, 1.215, y), sstep(1.395, 1.465, y - 0.5 * X * sstep(0.05, 0.1, X)), hw]);
  for (const [b, w] of tmp) if (b === B.chest && cl > 0) out.push([B.chest, w * (1 - cl)], [B['clav' + s], w * cl]); else out.push([b, w]);
  return out;
};
/** Face: jaw splits exactly along the mouth, blending wider past the corners; lids, lips, brows and cheeks each have soft patches of their own. */
export const headW = (x: number, y: number, z: number): W => {
  const base = bodyW(x, y, z), X = abs(x), s = x >= 0 ? 'L' : 'R', M = MOUTH_Y; if (y < 1.49) return base;
  const head = base.reduce((a, [b, w]) => a + (b === B.head ? w : 0), 0); if (head < 0.01) return base;
  const width = lerp(0.0004, 0.022, sstep(MOUTH_W - 0.002, 0.052, X)) + 0.02 * sstep(0.08, 0.045, z), jaw = sstep(-width, width, mouthLine(Math.min(X, 0.034)) - y - 0.1 * Math.max(0, 0.06 - z)) * sstep(-0.035, 0.035, z) * sstep(1.5, 1.52, y + z * 0.3);
  const front = sstep(0.035, 0.07, z), up = y > mouthLine(X) ? 1 : 0;
  const c = 0.86 * exp(-(((X - 0.034) / 0.0155) ** 2) - ((y - M - 0.001) / 0.019) ** 2) * front + 0.3 * bump(X, y, z, 0.05, 1.6, 0.08, 0.02, 0.018, 0.04), br = 0.82 * bump(X, y, z, 0.044, 1.695, 0.095, 0.044, 0.0175, 0.06);
  const lu = 0.85 * exp(-((X / 0.0225) ** 2) - ((y - M - 0.006) / 0.0115) ** 2) * front * up, ld = 0.85 * exp(-((X / 0.0225) ** 2) - ((y - M + 0.007) / 0.012) ** 2) * front * (1 - up);
  // Lower lid: skin that turns about the eye centre, fading into the cheek.
  const ex = X - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = len(ex, ey, ez), az = Math.atan2(ex, Math.max(ez, 0.001)), el = Math.atan2(ey, Math.hypot(ex, ez));
  const lid = z > 0.055 && r < EYE_R + 0.02 ? 0.92 * sstep(-0.95, -0.38, el) * sstep(0.22, -0.05, el) * sstep(1.25, 0.8, abs(az)) * sstep(EYE_R + 0.018, EYE_R + 0.008, r) : 0;
  const sum = c + br + lu + ld + lid, q = sum > 1 ? 1 / sum : 1, free = clamp(1 - sum), out = base.filter(b => b[0] !== B.head);
  out.push([B.head, head * free * (1 - jaw)], [B.jaw, head * free * jaw], [B['mouth' + s], head * c * q], [B['brow' + s], head * br * q], [B.lipU, head * lu * q], [B.lipD, head * ld * q], [B['lidD' + s], head * lid * q]);
  return out;
};
export const rigid = (b: string) => (): W => [[B[b], 1]];
export const sided = (b: string) => (x: number): W => [[B[b + (x >= 0 ? 'L' : 'R')], 1]];
