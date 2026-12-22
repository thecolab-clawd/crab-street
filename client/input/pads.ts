// Gamepad quirks: who made it, and what its buttons are really called.
import type { Family } from './types.ts';

export interface PadState { b: number[]; lx: number; ly: number; rx: number; ry: number; }  // b: 0..1 in standard order
const IDS = /(?:vendor:\s*([0-9a-f]{3,4})\s+product:\s*([0-9a-f]{3,4}))|^([0-9a-f]{3,4})-([0-9a-f]{3,4})-/i; // Chrome | Firefox

export function identify(id: string): { family: Family; name: string } {
  const m = IDS.exec(id); const vid = (m?.[1] ?? m?.[3] ?? '').toLowerCase().padStart(4, '0'), pid = (m?.[2] ?? m?.[4] ?? '').toLowerCase().padStart(4, '0');
  const s = id.toLowerCase();
  if (vid === '054c' || /dualshock|dualsense|playstation|ps[345]\b|sony/.test(s) || (/^wireless controller/.test(s) && vid === '0000'))
    return { family: 'playstation', name: /0ce6|0df2/.test(pid) || /dualsense/.test(s) ? 'DualSense' : /05c4|09cc|0ba0/.test(pid) || /dualshock/.test(s) ? 'DualShock 4' : 'PlayStation pad' };
  if (vid === '045e' || /xbox|xinput|x-box|microsoft/.test(s)) return { family: 'xbox', name: 'Xbox pad' };
  return { family: 'generic', name: 'Gamepad' };
}

const val = (g: Gamepad, i: number) => { const b = g.buttons[i] as GamepadButton | undefined; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; };
const ax = (g: Gamepad, i: number) => { const v = g.axes[i]; return Number.isFinite(v) ? v : 0; };
/** Trigger on an axis rests at -1, but browsers report 0 until it is first touched. */
const trig = (g: Gamepad, i: number, seen: Set<number>) => { const v = ax(g, i); if (v !== 0) seen.add(i); return seen.has(i) ? (v + 1) / 2 : 0; };
// What lives at each standard position 0..16 on pads the browser did not remap. -1 = not a button.
const LINUX_XBOX = [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10, -1, -1, -1, -1, 8];
const LINUX_PS = [0, 1, 3, 2, 4, 5, 6, 7, 8, 9, 11, 12, -1, -1, -1, -1, 10];
const RAW_PS = [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11, -1, -1, -1, -1, 12];
const HAT = [[1, 0, 0, 0], [1, 0, 0, 1], [0, 0, 0, 1], [0, 1, 0, 1], [0, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 0], [1, 0, 1, 0]]; // up, down, left, right

export function readPad(g: Gamepad, family: Family, out: PadState, seen: Set<number>): PadState {
  const b = out.b, n = g.axes.length;
  if (g.mapping === 'standard' || (n < 5 && g.buttons.length >= 12)) {
    for (let i = 0; i < 18; i++) b[i] = val(g, i);
    out.lx = ax(g, 0); out.ly = ax(g, 1); out.rx = ax(g, 2); out.ry = ax(g, 3); return out;
  }
  const rawPs = family === 'playstation' && n >= 9, map = rawPs ? RAW_PS : family === 'playstation' ? LINUX_PS : LINUX_XBOX;
  for (let i = 0; i < 17; i++) b[i] = map[i] < 0 ? 0 : val(g, map[i]);
  b[17] = 0; out.lx = ax(g, 0); out.ly = ax(g, 1);
  if (rawPs) {
    out.rx = ax(g, 2); out.ry = ax(g, 5);
    const h = Math.round((ax(g, 9) + 1) * 3.5), d = ax(g, 9) !== 0 || seen.has(9) ? HAT[h] : undefined; // idle reads far outside -1..1
    if (ax(g, 9) !== 0) seen.add(9);
    if (d) for (let i = 0; i < 4; i++) b[12 + i] = d[i];
  } else {
    out.rx = ax(g, 3); out.ry = ax(g, 4);
    b[6] = Math.max(b[6], trig(g, 2, seen)); b[7] = Math.max(b[7], trig(g, 5, seen));
    b[12] = +(ax(g, 7) < -.5); b[13] = +(ax(g, 7) > .5); b[14] = +(ax(g, 6) < -.5); b[15] = +(ax(g, 6) > .5);
  }
  return out;
}

/** Radial deadzone, then a curve: small tilts stay small, full tilt is always reachable on worn sticks. */
export function stick(x: number, y: number, out: { x: number; y: number; m: number }, inner = .16, outer = .94, curve = 1.3) {
  const m = Math.hypot(x, y); if (m <= inner) { out.x = out.y = out.m = 0; return out; }
  const k = Math.min(1, (m - inner) / (outer - inner)) ** curve; out.x = x / m * k; out.y = y / m * k; out.m = k; return out;
}
