// Button prompts, drawn as inline SVG so they take any size and need no download.
import type { Family, GlyphName } from './types.ts';
import type { KeyMap, PadMap } from './bindings.ts';

const INK = '#14110f', PAPER = '#f3ead6';
const svg = (w: number, label: string, body: string) => `<svg class="gl" viewBox="0 0 ${w} 32" style="--w:${w / 32}" role="img" aria-label="${label}">${body}</svg>`;
const disc = (inner: string) => `<circle cx="16" cy="16" r="15" fill="${INK}"/><circle cx="16" cy="16" r="12.6" fill="none" stroke="${PAPER}" stroke-width="1" opacity=".45"/>${inner}`;
const txt = (x: number, y: number, s: string, size: number, fill = PAPER) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Barlow Condensed',sans-serif" font-weight="700" font-size="${size}" fill="${fill}">${s}</text>`;
const line = (d: string, c: string, w = 2.8) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;

const XB = [['A', '#7fd65a'], ['B', '#ff6a55'], ['X', '#5db7ff'], ['Y', '#ffd23f']];
const PS = [
  ['Cross', line('M10.5 10.5l11 11m0-11l-11 11', '#8fb4ff')], ['Circle', `<circle cx="16" cy="16" r="6.4" fill="none" stroke="#ff7a70" stroke-width="2.8"/>`],
  ['Square', line('M10.5 10.5h11v11h-11z', '#ff9fd6')], ['Triangle', line('M16 9l7 12H9z', '#5fe0b0')],
];
const GEN = ['1', '2', '3', '4'];
const shoulder = (s: string) => svg(42, s, `<path d="M6 7h30q5 0 5 6v8q0 4-4 4H5q-4 0-4-4v-6q0-8 5-8z" fill="${INK}"/>${txt(21, 22.5, s, 18)}`);
const trigger = (s: string) => svg(38, s, `<path d="M10 2h18q8 0 8 10v14q0 4-4 4H6q-4 0-4-4V12Q2 2 10 2z" fill="${INK}"/>${txt(19, 23, s, 18)}`);
const stickG = (s: string, label: string, extra = '') => svg(32, label, `<circle cx="16" cy="16" r="15" fill="${INK}"/><circle cx="16" cy="16" r="9.5" fill="${PAPER}"/>${txt(16, 21.5, s, 15, INK)}${extra}`);
const nubs = `<path d="M16 1.6l3 3.4h-6zM16 30.4l3-3.4h-6zM1.6 16L5 13v6zM30.4 16L27 13v6z" fill="${PAPER}"/>`;
const pad = (hot: number) => { // d-pad with one arm lit; -1 none, 4 left+right
  const arm = ['M12 3h8v9h-8z', 'M12 20h8v9h-8z', 'M3 12h9v8H3z', 'M20 12h9v8h-9z'];
  return `<path d="M11 1h10v10h10v10H21v10H11V21H1V11h10z" fill="${INK}"/>` + arm.map((d, i) => (hot === i || (hot === 4 && i > 1) ? `<path d="${d}" fill="${PAPER}"/>` : '')).join('');
};
const menuBtn = (label: string) => svg(32, label, disc(line('M10 11.5h12M10 16h12M10 20.5h12', PAPER, 2.2)));

export function padGlyph(btn: number, fam: Family): string {
  const ps = fam === 'playstation';
  if (btn < 4) {
    if (ps) return svg(32, PS[btn][0], disc(PS[btn][1]));
    if (fam === 'generic') return svg(32, 'Button ' + GEN[btn], disc(txt(16, 22.5, GEN[btn], 19)));
    return svg(32, XB[btn][0], disc(txt(16, 23, XB[btn][0], 20, XB[btn][1])));
  }
  switch (btn) {
    case 4: return shoulder(ps ? 'L1' : 'LB'); case 5: return shoulder(ps ? 'R1' : 'RB');
    case 6: return trigger(ps ? 'L2' : 'LT'); case 7: return trigger(ps ? 'R2' : 'RT');
    case 8: return svg(32, ps ? 'Create' : 'View', disc(ps ? line('M12 10v12M16 9v12M20 10v12', PAPER, 2) : line('M10 10h8v8h-8zM14 14h8v8h-8z', PAPER, 2)));
    case 9: return menuBtn(ps ? 'Options' : 'Menu');
    case 10: return stickG(ps ? 'L3' : 'LS', 'Click left stick'); case 11: return stickG(ps ? 'R3' : 'RS', 'Click right stick', `<path d="M16 32l-4-5h8z" fill="#ff4b1f"/>`);
    case 12: case 13: case 14: case 15: return svg(32, 'D-pad ' + ['up', 'down', 'left', 'right'][btn - 12], pad(btn - 12));
    default: return svg(32, 'Button ' + (btn + 1), disc(txt(16, 22, String(btn + 1), 16)));
  }
}

const NAMES: Record<string, string> = {
  ShiftLeft: 'SHIFT', ShiftRight: 'R SHIFT', Space: 'SPACE', Enter: 'ENTER', Escape: 'ESC', Backspace: 'BKSP', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'",
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', CapsLock: 'CAPS', AltRight: 'R ALT', PageUp: 'PGUP', PageDown: 'PGDN', Delete: 'DEL', Insert: 'INS',
  NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -', NumpadDecimal: 'NUM .', NumpadEnter: 'NUM ENT', NumpadMultiply: 'NUM *', NumpadDivide: 'NUM /',
};
const ARROWS: Record<string, string> = { ArrowUp: 'M16 23V10m-5 5l5-5.5 5 5.5', ArrowDown: 'M16 9v13m-5-5l5 5.5 5-5.5', ArrowLeft: 'M23 16H10m5-5l-5.5 5 5.5 5', ArrowRight: 'M9 16h13m-5-5l5.5 5-5.5 5' };
let layout: { get(code: string): string | undefined } | null = null;
// Letters are bound by position; on AZERTY and friends the printed letter differs, so ask when the browser can tell us.
(globalThis.navigator as any)?.keyboard?.getLayoutMap?.().then((m: any) => { layout = m; }, () => {});
export function keyLabel(code: string): string {
  if (NAMES[code] && !layout?.get(code)) return NAMES[code];
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  return (layout?.get(code) ?? NAMES[code] ?? code.replace(/^(Key|Digit)/, '')).toUpperCase();
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export function keyGlyph(code: string): string {
  const cap = (w: number, inner: string, label: string) => svg(w, label, `<rect x="1" y="2" width="${w - 2}" height="29" rx="4" fill="${INK}"/><rect x="3.5" y="4" width="${w - 7}" height="22" rx="2.5" fill="${PAPER}"/>${inner}`);
  if (ARROWS[code]) return cap(32, line(ARROWS[code], INK, 2.6).replace(/^<path/, '<path transform="translate(0 -1)"'), code.slice(5) + ' arrow');
  const s = keyLabel(code), w = s.length < 2 ? 32 : 14 + s.length * 8.4;
  return cap(w, txt(w / 2, s.length < 2 ? 22 : 21, esc(s), s.length < 2 ? 19 : 16, INK), esc(s));
}
const touchG = (s: string) => { const w = 16 + s.length * 8.6; return svg(w, s, `<rect x="1" y="3" width="${w - 2}" height="26" rx="13" fill="${INK}"/>${txt(w / 2, 22, s, 17)}`); };
const TOUCH: Partial<Record<GlyphName, string>> = { move: 'LEFT THUMB', aim: 'SWIPE', skill: 'SWIPE', super: 'SEND', power: 'POWER', switch: 'SWITCH', sprint: 'PUSH FURTHER', close: 'CLOSE', stepover: 'SWIPE', ok: 'TAP', back: 'BACK', start: 'PAUSE', pause: 'PAUSE' };

const MENU_BTN: Partial<Record<GlyphName, number>> = { ok: 0, back: 1, alt: 2, alt2: 3, tabL: 4, tabR: 5, start: 9 };
/** Menu keys per keyboard half, so two people sharing a keyboard see their own. */
const MENU_KEY: Record<'kb1' | 'kb2' | 'any', Partial<Record<GlyphName, string>>> = {
  kb1: { ok: 'Space', back: 'Escape', alt: 'KeyF', alt2: 'KeyR', tabL: 'KeyQ', tabR: 'KeyE', start: 'KeyP' },
  kb2: { ok: 'Enter', back: 'Backspace', alt: 'Slash', alt2: 'Quote', tabL: 'PageUp', tabR: 'PageDown', start: 'Backslash' },
  any: { ok: 'Enter', back: 'Escape', alt: 'KeyF', alt2: 'KeyR', tabL: 'KeyQ', tabR: 'KeyE', start: 'KeyP' },
};
export function drawGlyph(name: GlyphName, fam: Family, set: 'kb1' | 'kb2' | 'any', padm: PadMap | null, keys: KeyMap | null): string {
  if (fam === 'touch') return touchG(TOUCH[name] ?? name.toUpperCase());
  if (padm) {
    if (name === 'move') return stickG('L', 'Left stick', nubs);
    if (name === 'aim' || name === 'skill') return stickG('R', 'Right stick', nubs);
    if (name === 'dpad') return svg(32, 'D-pad', pad(-1)); if (name === 'navLR') return svg(32, 'Left or right', pad(4));
    const i = MENU_BTN[name] ?? (padm as Record<string, number>)[name]; return i === undefined ? '' : padGlyph(i, fam);
  }
  const k = keys!;
  if (name === 'move') return [k.up, k.left, k.down, k.right].map(c => keyGlyph(c[0])).join('');
  if (name === 'aim') return keyGlyph(k.skill[0]);
  if (name === 'dpad') return [k.emoteU, k.emoteR, k.emoteD, k.emoteL].map(c => keyGlyph(c[0])).join('');
  if (name === 'navLR') return set === 'kb1' ? keyGlyph('KeyA') + keyGlyph('KeyD') : keyGlyph('ArrowLeft') + keyGlyph('ArrowRight');
  const code = MENU_KEY[set][name] ?? (k as Record<string, string[]>)[name]?.[0]; return code ? keyGlyph(code) : '';
}
