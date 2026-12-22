// Default layouts and safe reading of saved ones. Saved bindings live in settings.bindings under the device id.
import { ACTIONS, KEY_MOVES, type Action, type KeyAction } from './types.ts';

export type PadMap = Record<Action, number>;          // standard-mapping button index
export type KeyMap = Record<KeyAction, string[]>;     // KeyboardEvent.code; every entry works, the first is shown

export const PAD_DEFAULT: PadMap = {
  pass: 0, lob: 1, shoot: 2, super: 3, switch: 4, power: 5, close: 6, sprint: 7,
  stepover: 11, emoteU: 12, emoteD: 13, emoteL: 14, emoteR: 15, pause: 9,
};
// Two clusters on the full layout: J K L for one relaxed player, F G H so two people fit on one keyboard.
// Ctrl is never used: Ctrl+W closes the tab.
export const KB1_DEFAULT: KeyMap = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  pass: ['KeyJ', 'KeyF'], shoot: ['KeyK', 'KeyG'], lob: ['KeyL', 'KeyH'], super: ['KeyI', 'KeyR'], skill: ['KeyO', 'KeyE'], power: ['KeyU', 'KeyT'],
  switch: ['KeyQ'], sprint: ['ShiftLeft'], close: ['Space', 'KeyC'], stepover: ['KeyV'],
  emoteU: ['Digit1'], emoteR: ['Digit2'], emoteD: ['Digit3'], emoteL: ['Digit4'], pause: ['Escape'],
};
export const KB2_DEFAULT: KeyMap = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
  pass: ['Comma', 'Numpad1'], shoot: ['Period', 'Numpad2'], lob: ['Slash', 'Numpad3'], super: ['Semicolon', 'Numpad5'], skill: ['BracketLeft', 'Numpad6'], power: ['Quote', 'Numpad4'],
  switch: ['Enter', 'Numpad0'], sprint: ['ShiftRight', 'NumpadAdd'], close: ['KeyM', 'NumpadDecimal'], stepover: ['BracketRight', 'Numpad9'],
  emoteU: ['Digit7'], emoteR: ['Digit8'], emoteD: ['Digit9'], emoteL: ['Digit0'], pause: ['Backspace'],
};
export const KEY_ACTIONS: readonly KeyAction[] = [...KEY_MOVES, ...ACTIONS];
/** Keys the browser or the OS needs; binding them would strand someone. */
export const RESERVED = new Set(['Tab', 'MetaLeft', 'MetaRight', 'F5', 'F11', 'F12', 'ControlLeft', 'ControlRight', 'AltLeft', 'ContextMenu']);

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? x as Record<string, unknown> : {});
export function padMap(saved: unknown): PadMap {
  const o = obj(saved), m = { ...PAD_DEFAULT };
  for (const a of ACTIONS) { const v = o[a]; if (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 20) m[a] = v as number; }
  // a damaged save could bind one button twice: fall back rather than fire two things at once
  return new Set(Object.values(m)).size === ACTIONS.length ? m : { ...PAD_DEFAULT };
}
export function keyMap(saved: unknown, def: KeyMap): KeyMap {
  const o = obj(saved), m = {} as KeyMap, seen = new Set<string>();
  for (const a of KEY_ACTIONS) {
    const v = o[a]; const ok = Array.isArray(v) && v.length > 0 && v.length <= 3 && v.every(c => typeof c === 'string' && c.length < 24);
    m[a] = ok ? [...v as string[]] : [...def[a]];
  }
  for (const a of KEY_ACTIONS) for (const c of m[a]) { if (seen.has(c)) return structuredClone(def); seen.add(c); }
  return m;
}
/** Bind and swap. Returns the action that had the button, if any. */
export function bindPad(m: PadMap, a: Action, button: number): Action | undefined {
  const other = ACTIONS.find(x => x !== a && m[x] === button);
  if (other) m[other] = m[a];
  m[a] = button; return other;
}
export function bindKey(m: KeyMap, a: KeyAction, code: string): KeyAction | undefined {
  const old = m[a][0]; const other = KEY_ACTIONS.find(x => x !== a && m[x].includes(code));
  if (other) m[other] = m[other].length > 1 ? m[other].filter(c => c !== code) : [old];
  // a second key that already belonged to this action just becomes the main one
  m[a] = [code, ...m[a].slice(1).filter(c => c !== code)];
  return other;
}
