// Facecam meets the app: the net client feeds it, the interface shows it, and the runtime tells it when a face deserves the big screen.
import type { AppApi } from '../ui/api.ts'; import type { OnlineClient } from '../net/index.ts'; import type { NetSession } from '../net/session.ts';
import { Phase, type MatchConfig, type MatchState, type Team } from '../../shared/types.ts'; import { teamOf } from '../../shared/constants.ts';
import { createFacecam, facecamScreen, roomFrom, type Facecam } from './index.ts';

export interface FacecamGlue { readonly fc: Facecam; readonly api: NonNullable<AppApi['facecam']>; frame(dt: number, hush: boolean): void; results(s: MatchState, c: MatchConfig): void; }
/** The person behind a goal: whoever scored it, or in a duel whoever runs the side that got it. Own goals and bots have no face. */
export function goalSlot(s: MatchState, c: MatchConfig, team: Team): number {
  const boss = c.controllers.find(d => d.scope === 'team' && d.team === team); if (boss) return boss.slot;
  return s.scorer >= 0 && teamOf(s.scorer) === team ? s.controls.find(k => k.body === s.scorer)?.slot ?? -1 : -1;
}
/** The best human on the winning side; on either side after a draw. `forfeit` overrules the score. */
export function starSlot(s: MatchState, c: MatchConfig, forfeit: Team | null = null): number {
  const win = forfeit ?? (s.score[0] === s.score[1] ? null : s.score[0] > s.score[1] ? 0 : 1); let best = -1, top = -1;
  for (const d of c.controllers) if (win === null || d.team === win) {
    let v = 0; s.stats.forEach((x, i) => { if (d.scope === 'team' ? teamOf(i) === d.team : i === d.body) v += x.goals * 5 + x.assists * 3 + x.megs * 2 + x.tackles + x.tricks * .4; }); if (v > top) { top = v; best = d.slot; }
  }
  return best;
}
export function wireFacecam(online: OnlineClient, o: { toast(m: string, color?: string): void; targetFps(): number }): FacecamGlue {
  const fc = createFacecam({ send: t => online.signal(t), toast: o.toast, targetFps: o.targetFps }); let phase = -1, score: number[] = [0, 0], big: unknown = null, hushed = false, docked = 0;
  online.facecam = { room: (r, me, up) => fc.setRoom(roomFrom(r, me, up)), heard: m => fc.receive(m) };
  return {
    fc, api: {
      label: () => fc.label, screen: shell => facecamScreen(shell, fc),
      faces(el) { // beside each player's card in the lobby, which draws its seats in seat order; the row catches anyone without one
        fc.view.attach(el); const seats = el ? [...(el.closest('.lobby')?.querySelectorAll<HTMLElement>('.seat') ?? [])] : []; for (let i = 0; i < Math.max(docked, seats.length); i++) fc.view.dock(i, seats[i] ?? null); docked = seats.length;
      },
    },
    frame(dt, hush) {
      fc.update(dt); if (hush !== hushed) { hushed = hush; fc.view.setVisible(!hush); }
      const ss = online.session as NetSession | null, s = ss?.confirmed; if (big && big !== ss) { big = null; fc.view.spotlight(-1, null); }
      if (!ss || !s) { phase = -1; return; } if (s.phase === Phase.Goal && phase !== Phase.Goal && phase >= 0) { const t = s.score[1] > score[1] ? 1 : 0, slot = goalSlot(s, ss.config, t); if (slot >= 0) fc.view.spotlight(slot, 'goal'); }
      phase = s.phase; score = [s.score[0], s.score[1]];
    },
    results(s, c) { const slot = starSlot(s, c, online.state?.forfeit ?? null); if (slot >= 0 && fc.view.spotlight(slot, 'results')) big = online.session; },
  };
}
