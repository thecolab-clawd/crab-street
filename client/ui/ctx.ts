// What every screen gets handed. Screens import each other's makers through `go` to avoid import cycles.
import type { AppApi, SlotDevice } from './api.ts';
import type { Shell } from './shell.ts';
import type { Human, MatchPlan } from './match.ts';
import type { MatchConfig, MatchState } from '../../shared/types.ts';
import { profile, type Active } from '../profile.ts';
import { rosterById, ROSTER } from '../../shared/content/roster.ts';
import { big, g, h } from './kit.ts';

/** What kind of match is on, so results and pause know where to go next. */
export interface MatchMeta { kind: 'solo' | 'same' | 'tour' | 'training' | 'online'; tourId?: string; drill?: number; plan?: MatchPlan; }
export interface Ctx {
  app: AppApi; shell: Shell; meta: MatchMeta | null;
  /** Who holds what in the current match. */
  devices: SlotDevice[];
  start(plan: MatchPlan, meta: MatchMeta): void;
  /** Same match, fresh start, same hands on the same slots. */
  again(cfg?: MatchConfig): void;
  /** Leave the match and land on a menu. */
  quitTo(where: 'main' | 'tour' | 'training' | 'solo' | 'same' | 'online'): void;
  go: {
    main(): void; solo(): void; same(): void; online(code?: string): void; lobby(): void; tour(): void; training(): void;
    people(pick?: (a: Active) => void): void; creator(slot: 0 | 1 | 2): void; locker(tab?: string): void; settings(tab?: string): void; howto(tab?: string): void; credits(): void;
    options(humans: Human[]): void; pause(device?: string): void; results(s: MatchState, c: MatchConfig): void;
  };
}
export const head = (title: string, note = '', extra: Node | null = null) => h('div.head', null, big(title, 'worn'), note ? h('p', null, note) : null, extra);
export const purse = () => h('div.purse', null, h('i', null, 'Cred'), String(profile.data.cred));
/** Everyone the player can take the field as, in browse order. */
export function choices(): Active[] {
  const out: Active[] = ROSTER.filter(r => profile.owns('char', r.id)).map(r => ({ kind: 'roster', id: r.id }));
  profile.data.looks.forEach((l, i) => { if (l) out.push({ kind: 'custom', slot: i as 0 | 1 | 2 }); }); return out;
}
export const sameActive = (a: Active, b: Active) => a.kind === b.kind && (a.kind === 'roster' ? a.id === (b as any).id : a.slot === (b as any).slot);
export const step = <T>(list: readonly T[], i: number, d: number) => list[(i + d + list.length * 4) % list.length];
export const nickOf = (id: string) => rosterById(id)?.nick ?? '';
export { g };
