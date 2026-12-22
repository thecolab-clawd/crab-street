// The save file. localStorage, versioned, and read as if a stranger wrote it: anything odd falls back to a default.
import type { Appearance, CosmeticSlot, MatchConfig, PlayerStats, Settings } from '../shared/types.ts';
import { COSMETICS, cosmetic, defaultLook, validateLook } from '../shared/content/cosmetics.ts';
import { ROSTER, rosterById } from '../shared/content/roster.ts';

const KEY = 'crabstreet.save', VERSION = 1;
export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto', resScale: 1, fpsCap: 0, motionBlur: false, shake: 1, camera: 'tele', camZoom: 1,
  master: .8, music: .6, sfx: .9, crowd: .7, ui: .7, mutedTracks: [],
  rumble: true, assistAim: .6, autoSwitch: 'full', bindings: {}, glyphs: 'auto', touchScale: 1, touchLeft: false, mouseAim: false, radar: false, hints: true,
  inputDelay: false, colorblind: 'off', reducedMotion: false, bigText: false, playerMarkers: 'team', ballTrail: true,
};
const CHOICES: Partial<Record<keyof Settings, readonly unknown[]>> = {
  quality: ['auto', 'low', 'medium', 'high', 'ultra'], fpsCap: [0, 30, 60, 120], camera: ['tele', 'street', 'chase'], autoSwitch: ['off', 'passes', 'full'],
  glyphs: ['auto', 'xbox', 'playstation', 'keyboard'], colorblind: ['off', 'deutan', 'protan', 'tritan'], playerMarkers: ['mine', 'team', 'all'],
};
const RANGE: Partial<Record<keyof Settings, [number, number]>> = { resScale: [.4, 1.5], shake: [0, 1.5], camZoom: [.7, 1.4], master: [0, 1], music: [0, 1], sfx: [0, 1], crowd: [0, 1], ui: [0, 1], assistAim: [0, 1], touchScale: [.7, 1.4] };

export interface SavedLook { name: string; look: Appearance; superId: string; celebration: string; }
export type Active = { kind: 'roster'; id: string } | { kind: 'custom'; slot: 0 | 1 | 2 };
export interface Totals { played: number; won: number; goals: number; assists: number; tackles: number; megs: number; tricks: number; }
export interface QuickPrefs { mode: MatchConfig['mode']; court: MatchConfig['court']; time: MatchConfig['time']; difficulty: MatchConfig['difficulty']; powerups: boolean; scope: 'team' | 'player'; home: string; away: string; }
export interface Save {
  v: number; cred: number; name: [number, number]; owned: string[];         // 'ball:neon', 'char:roxy', 'hat:beanie'
  ball: string; active: Active; looks: (SavedLook | null)[]; tour: string[]; drills: string[]; tourChar: Active | null;
  quick: QuickPrefs; settings: Settings; totals: Totals; seen: Record<string, number>;
}
const own = (o: any, k: string) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v: unknown, d: string, max = 40) => (typeof v === 'string' && v.length <= max ? v : d);
const list = (v: unknown, max = 600) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length < 48))].slice(0, max) : []);
const one = <T>(v: unknown, of: readonly T[], d: T) => (of.includes(v as T) ? v as T : d);

function settings(x: unknown): Settings {
  const s: any = structuredClone(DEFAULT_SETTINGS);
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = own(x, k), d = DEFAULT_SETTINGS[k]; if (v === undefined) continue;
    if (CHOICES[k]) s[k] = one(v, CHOICES[k]!, d); else if (RANGE[k]) s[k] = num(v, ...RANGE[k]!, d as number); else if (typeof d === 'boolean') s[k] = typeof v === 'boolean' ? v : d;
  }
  s.mutedTracks = list(own(x, 'mutedTracks'), 40);
  const b = own(x, 'bindings'); // shape is checked again by client/input/bindings.ts on use
  if (b && typeof b === 'object' && !Array.isArray(b)) for (const k of Object.keys(b).slice(0, 12)) if (/^(kb[12]|pad\d{1,2})$/.test(k) && b[k] && typeof b[k] === 'object') s.bindings[k] = b[k];
  return s;
}
function savedLook(x: unknown): SavedLook | null {
  if (!x || typeof x !== 'object') return null; const sup = str(own(x, 'superId'), 'comet'), cel = str(own(x, 'celebration'), 'fistpump');
  return { name: str(own(x, 'name'), 'Nobody', 24), look: validateLook(own(x, 'look')), superId: cosmetic('super', sup) ? sup : 'comet', celebration: cosmetic('celebration', cel) ? cel : 'fistpump' };
}
const activeOf = (a: any, looks: (SavedLook | null)[]): Active => {
  const slot = own(a, 'slot'), id = own(a, 'id');
  if (own(a, 'kind') === 'custom' && (slot === 0 || slot === 1 || slot === 2) && looks[slot]) return { kind: 'custom', slot };
  return { kind: 'roster', id: typeof id === 'string' && rosterById(id) ? id : ROSTER[0].id };
};
export function parseSave(raw: unknown): Save {
  const o = raw, t = own(o, 'totals'), qk = own(o, 'quick'), nm = own(o, 'name'), rawLooks = own(o, 'looks'), looks = [0, 1, 2].map(i => savedLook(Array.isArray(rawLooks) ? rawLooks[i] : null));
  const ball = str(own(o, 'ball'), 'classic'), seen: Record<string, number> = {}; const sn = own(o, 'seen');
  if (sn && typeof sn === 'object') for (const k of Object.keys(sn).slice(0, 60)) seen[k] = num(sn[k], 0, 1e6, 0);
  const s: Save = {
    v: VERSION, cred: Math.floor(num(own(o, 'cred'), 0, 9999999, 150)), owned: list(own(o, 'owned')),
    name: [Math.floor(num(nm?.[0], 0, 999, Math.random() * 20)), Math.floor(num(nm?.[1], 0, 999, Math.random() * 20))],
    ball: cosmetic('ball', ball) ? ball : 'classic', looks, active: activeOf(own(o, 'active'), looks), tour: list(own(o, 'tour'), 40), drills: list(own(o, 'drills'), 40),
    tourChar: own(o, 'tourChar') ? activeOf(own(o, 'tourChar'), looks) : null,
    quick: {
      mode: one(own(qk, 'mode'), ['first5', 'timed', 'panna', 'golden'] as const, 'first5'), court: one(own(qk, 'court'), ['krd', 'bluff', 'mill'] as const, 'krd'), time: one(own(qk, 'time'), ['default', 'alt'] as const, 'default'),
      difficulty: one(own(qk, 'difficulty'), ['kickabout', 'street', 'legend', 'nightmare'] as const, 'street'), powerups: own(qk, 'powerups') !== false, scope: one(own(qk, 'scope'), ['team', 'player'] as const, 'team'), home: str(own(qk, 'home'), 'krd', 8), away: str(own(qk, 'away'), 'blf', 8),
    },
    settings: settings(own(o, 'settings')), seen,
    totals: { played: 0, won: 0, goals: 0, assists: 0, tackles: 0, megs: 0, tricks: 0 },
  };
  for (const k of Object.keys(s.totals) as (keyof Totals)[]) s.totals[k] = Math.floor(num(own(t, k), 0, 1e8, 0));
  if (s.ball !== 'classic' && !owns(s, 'ball', s.ball)) s.ball = 'classic';
  if (s.active.kind === 'roster' && !owns(s, 'char', s.active.id)) s.active = { kind: 'roster', id: ROSTER[0].id };
  return s;
}
export function owns(s: Save, slot: CosmeticSlot | 'char', id: string): boolean {
  const price = slot === 'char' ? rosterById(id)?.price : cosmetic(slot, id)?.price;
  return price === 0 || id === 'none' || s.owned.includes(slot + ':' + id);
}
/** What a look would cost to wear: catalogue items in it that are not owned yet. */
const WORN: CosmeticSlot[] = ['hair', 'beard', 'hat', 'glasses', 'mask', 'top', 'bottom', 'socks', 'shoes', 'wrist', 'neck', 'tattoo', 'brows', 'nose', 'eyes', 'mouth'];
export const unowned = (s: Save, look: Appearance) => WORN.map(k => cosmetic(k, (look as any)[k])).filter(c => c && !owns(s, c.slot, c.id)) as typeof COSMETICS;

/** Play pays. Nothing else does. */
export function credFor(st: PlayerStats, won: boolean, pay: number) {
  const rows: [string, number][] = [[won ? 'Won it' : 'Turned up', won ? 120 : 50], ['Goals', st.goals * 12], ['Assists', st.assists * 8], ['Through the legs', st.megs * 10], ['Tackles', st.tackles * 3], ['Showing off', Math.min(60, st.tricks * 2)]];
  const lines = rows.filter(r => r[1] > 0), sum = lines.reduce((n, r) => n + r[1], 0), total = Math.round(sum * pay);
  if (total !== sum) lines.push([pay > 1 ? 'Hard yards' : 'Easy crowd', total - sum]);
  return { lines, total };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Two tabs changed the same save. `base` is what both started from. What was earned adds up, lists keep what either gained, and for the rest
    whatever this tab changed wins. */
export function mergeSave(base: Save, mine: Save, theirs: Save): Save {
  const out: any = structuredClone(theirs), b: any = base, m: any = mine;
  const pick = (o: any, b: any, m: any, keys: string[]) => { for (const k of keys) if (!same(b[k], m[k])) o[k] = structuredClone(m[k]); };
  const add = (o: any, b: any, m: any, keys: string[]) => { for (const k of keys) o[k] = Math.max(0, (o[k] ?? 0) + (m[k] ?? 0) - (b[k] ?? 0)); };
  const join = (o: any, b: any, m: any, k: string) => { o[k] = [...o[k].filter((x: string) => m[k].includes(x) || !b[k].includes(x)), ...m[k].filter((x: string) => !b[k].includes(x) && !o[k].includes(x))]; };
  add(out, b, m, ['cred']); add(out.totals, b.totals, m.totals, Object.keys(m.totals)); add(out.seen, b.seen, m.seen, Object.keys(m.seen)); for (const k of ['owned', 'tour', 'drills']) join(out, b, m, k);
  pick(out, b, m, ['name', 'ball', 'active', 'tourChar']); pick(out.quick, b.quick, m.quick, Object.keys(m.quick)); pick(out.looks, b.looks, m.looks, ['0', '1', '2']);
  pick(out.settings, b.settings, m.settings, Object.keys(m.settings).filter(k => k !== 'mutedTracks')); join(out.settings, b.settings, m.settings, 'mutedTracks'); return parseSave(out);
}
/** Other tabs may have the game open too, so the file is never simply overwritten: `base` remembers what it said when this tab last looked. */
export class Profile {
  data: Save; private base: Save | null; private timer = 0; private subs = new Set<() => void>(); private syncs = new Set<() => void>();
  constructor() {
    this.data = this.read() ?? parseSave(null); this.base = structuredClone(this.data);
    try { addEventListener('pagehide', () => this.flush()); addEventListener('storage', e => { if (e.key === KEY) this.pull(); }); } catch { /* not in a page */ }
  }
  private read(): Save | null { try { const t = localStorage.getItem(KEY); return t === null ? null : parseSave(JSON.parse(t)); } catch { return null; /* damaged or blocked: start fresh */ } }
  /** Same objects, new contents: open screens hold on to `settings` and `quick`. */
  private adopt(s: Save) { const { settings, quick } = this.data; Object.assign(this.data, s, { settings: Object.assign(settings, s.settings), quick: Object.assign(quick, s.quick) }); }
  /** Another tab saved. Take it in, on top of anything here that is not saved yet. */
  private pull() { const there = this.read(); if (!there || !this.base || same(there, this.base)) return; this.adopt(same(this.data, this.base) ? structuredClone(there) : mergeSave(this.base, this.data, there)); this.base = there; for (const f of this.syncs) f(); }
  get settings() { return this.data.settings; }
  /** Batched: sliders change this many times a second. */
  save() { for (const f of this.subs) f(); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 250) as unknown as number; }
  /** Writes only what changed here, and checks the file first: the storage event may still be on its way, and never reaches a page being closed. */
  flush() {
    clearTimeout(this.timer); if (this.base && same(this.data, this.base)) return;
    const there = this.base && this.read(); if (there && !same(there, this.base)) this.adopt(mergeSave(this.base!, this.data, there));
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.base = structuredClone(this.data); } catch { if (there) this.base = there; /* private mode or full: play on */ }
  }
  /** The save changed under us, in another tab. */
  onSync(f: () => void) { this.syncs.add(f); return () => { this.syncs.delete(f); }; }
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  owns(slot: CosmeticSlot | 'char', id: string) { return owns(this.data, slot, id); }
  earn(n: number) { this.data.cred = Math.min(9999999, this.data.cred + Math.max(0, Math.round(n))); this.save(); }
  buy(slot: CosmeticSlot | 'char', id: string): boolean {
    const price = slot === 'char' ? rosterById(id)?.price : cosmetic(slot, id)?.price;
    if (price === undefined || this.owns(slot, id)) return this.owns(slot, id); if (this.data.cred < price) return false;
    this.data.cred -= price; this.data.owned.push(slot + ':' + id); this.save(); return true;
  }
  grant(slot: string, id: string) { const k = slot + ':' + id; if (!this.data.owned.includes(k)) { this.data.owned.push(k); this.save(); } }
  seen(k: string) { return this.data.seen[k] ?? 0; }
  see(k: string) { this.data.seen[k] = this.seen(k) + 1; this.save(); }
  reset() { this.data = parseSave(null); this.base = null; this.save(); }
}
export const profile = new Profile();
export { defaultLook };
