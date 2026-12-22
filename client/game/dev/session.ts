// STAND-IN until shared/setup.ts lands.
import type { MatchConfig, MatchSession, MatchState, PlayerInput, SimEvent } from '../../../shared/types.ts';
import { DT, PLAYERS } from '../../../shared/constants.ts';
import { cloneState, createBrain, createMatch, lerpState, step, think, setControllers } from '../../../shared/net/sim.ts';
export function createLocalSession(config: MatchConfig, localSlots: number[]): MatchSession {
  const s = createMatch(config), prev = cloneState(s), out = cloneState(s), brains = Array.from({ length: PLAYERS }, (_, i) => createBrain(config, i)); let acc = 0, ev: SimEvent[] = [], paused = false; const all = config.controllers.slice(), off = new Set<number>();
  return { config, online: false, localSlots, ping: 0, get status() { return s.phase === 4 ? 'ended' as const : 'live' as const; },
    update(dt, inputFor) { if (paused) return; acc = Math.min(acc + dt, .25); while (acc >= DT) { acc -= DT; cloneState(s, prev); const h: (PlayerInput | undefined)[] = []; for (const l of localSlots) if (!off.has(l)) h[l] = inputFor(l); const b = s.players.map((p, i) => (p.slot < 0 ? think(s, config, i, brains[i] as never) : undefined)); ev.push(...step(s, config, h, b)); } lerpState(prev, s, acc / DT, out); },
    view: () => out as MatchState, drain() { const e = ev; ev = []; return e; }, setSlotActive(slot, on) { if (on) off.delete(slot); else off.add(slot); setControllers(s, config, all.filter(d => !off.has(d.slot))); }, setPaused(p) { paused = p; }, leave() {} };
}
