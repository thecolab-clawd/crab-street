// Turns untrusted JSON into typed messages. Every field is read by name, checked, and copied into a fresh object;
// nothing from the wire is ever merged or used as a key, so there is no prototype to pollute.
import type { CourtId, Difficulty, ModeId } from '../shared/types.ts';
import { CODE_ALPHABET, CODE_LEN, PROTOCOL, SEATS, type ClientMsg, type Format, type WireOptions, type WirePlayer } from '../shared/net/protocol.ts';
import { cosmetic, validateLook } from '../shared/content/cosmetics.ts';
import { ROSTER } from '../shared/content/roster.ts';
import { COURTS } from '../shared/content/courts.ts';
import { BALLS } from '../shared/content/balls.ts';
import { QUICK_CHAT } from '../client/ui/content/chat.ts'; // pure data
import { cleanName } from './names.ts';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const own = (o: Obj, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const oneOf = <T extends string>(x: unknown, list: readonly T[]): T | undefined => list.find(v => v === x);
const whole = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : undefined);

const MODES: ModeId[] = ['first5', 'timed', 'panna', 'golden']; // training is a solo thing
const RULES: Record<ModeId, Pick<WireOptions, 'mode' | 'target' | 'seconds'>> = {
  first5: { mode: 'first5', target: 5, seconds: 0 }, timed: { mode: 'timed', target: 0, seconds: 180 }, panna: { mode: 'panna', target: 7, seconds: 0 }, golden: { mode: 'golden', target: 1, seconds: 0 }, training: { mode: 'first5', target: 5, seconds: 0 },
};
const LEVELS: Difficulty[] = ['kickabout', 'street', 'legend', 'nightmare'];
const COURT_IDS = COURTS.map(c => c.id) as CourtId[], BALL_IDS = BALLS.map(b => b.id);
export const defaultOptions = (open: boolean, format: Format = 'crew'): WireOptions => ({ mode: 'first5', target: 5, seconds: 0, court: 'krd', time: 'default', ball: 'classic', difficulty: 'street', powerups: true, open, format });

/** Applies whatever is valid in `x` on top of `base`; invalid fields are ignored. */
export function readOptions(x: unknown, base: WireOptions): WireOptions {
  const o = { ...base }; if (!isObj(x)) return o;
  const mode = oneOf(own(x, 'mode'), MODES); if (mode && mode !== o.mode) Object.assign(o, RULES[mode]); // a new mode brings its usual rules, unless the same message says otherwise
  o.court = oneOf(own(x, 'court'), COURT_IDS) ?? o.court;
  o.time = oneOf(own(x, 'time'), ['default', 'alt'] as const) ?? o.time; o.ball = oneOf(own(x, 'ball'), BALL_IDS) ?? o.ball;
  o.difficulty = oneOf(own(x, 'difficulty'), LEVELS) ?? o.difficulty;
  o.target = whole(own(x, 'target'), 0, 21) ?? o.target; o.seconds = whole(own(x, 'seconds'), 0, 900) ?? o.seconds;
  const p = own(x, 'powerups'), open = own(x, 'open'); if (typeof p === 'boolean') o.powerups = p; if (typeof open === 'boolean') o.open = open;
  // Every online match must be able to end by itself.
  if (o.mode !== 'golden' && !o.target && !o.seconds) o.target = 5;
  if (o.mode === 'timed' && !o.seconds) o.seconds = 180;
  return o;
}
function readPlayer(x: unknown): WirePlayer | null {
  if (!isObj(x)) return null;
  const id = own(x, 'characterId'), sup = own(x, 'superId'), cel = own(x, 'celebration'), who = ROSTER.find(r => r.id === id) ?? ROSTER[0];
  const sw = oneOf(own(x, 'autoSwitch'), ['off', 'passes', 'full'] as const);
  return {
    name: cleanName(own(x, 'name')), characterId: who.id, look: validateLook(own(x, 'look')),
    superId: typeof sup === 'string' && cosmetic('super', sup) ? sup : who.superId,
    celebration: typeof cel === 'string' && cosmetic('celebration', cel) ? cel : who.celebration, ...(sw ? { autoSwitch: sw } : {}),
  };
}
const readFormat = (x: unknown): Format => (x === 'duel' ? 'duel' : 'crew');
export const readCode = (x: unknown): string | null => {
  const s = typeof x === 'string' && x.length <= 12 ? x.trim().toUpperCase() : '';
  return s.length === CODE_LEN && [...s].every(c => CODE_ALPHABET.includes(c)) ? s : null;
};
/** null = drop it. 'version' = an old page talking to a new server (or the reverse). */
export function readMessage(text: string): ClientMsg | 'version' | null {
  let x: unknown; try { x = JSON.parse(text); } catch { return null; }
  if (!isObj(x)) return null;
  const t = own(x, 't'), v = PROTOCOL;
  if (t === 'create' || t === 'join' || t === 'quick' || t === 'resume') {
    if (own(x, 'v') !== v) return 'version';
    if (t === 'resume') { const token = own(x, 'token'), ev = whole(own(x, 'ev'), 0, 2 ** 40); return typeof token === 'string' && /^[\w-]{22}$/.test(token) && ev !== undefined ? { t, v, token, ev } : null; }
    const me = readPlayer(own(x, 'me')); if (!me) return null;
    if (t === 'create') { const o = own(x, 'options'); return { t, v, me, options: readOptions(o, defaultOptions(false, isObj(o) ? readFormat(own(o, 'format')) : 'crew')) }; }
    return t === 'quick' ? { t, v, me, format: readFormat(own(x, 'format')) } : { t, v, me, code: readCode(own(x, 'code')) ?? '' };
  }
  switch (t) {
    case 'me': { const me = readPlayer(own(x, 'me')); return me && { t, me }; }
    case 'seat': { const seat = whole(own(x, 'seat'), 0, SEATS - 1); return seat === undefined ? null : { t, seat }; }
    case 'chat': { const id = whole(own(x, 'id'), 0, QUICK_CHAT.length - 1); return id === undefined ? null : { t, id }; }
    case 'ready': { const on = own(x, 'on'); return typeof on === 'boolean' ? { t, on } : null; }
    case 'options': { const o = own(x, 'options'); return isObj(o) ? { t, options: o as Partial<WireOptions> } : null; } // checked field by field against the room's own options
    case 'kick': { const id = whole(own(x, 'id'), 1, 2 ** 31); return id === undefined ? null : { t, id }; }
    case 'loading': case 'lock': { const on = own(x, 'on'); return typeof on === 'boolean' ? { t, on } : null; }
    case 'start': case 'rematch': case 'lobby': case 'leave': case 'claim': return { t };
  }
  return null;
}
