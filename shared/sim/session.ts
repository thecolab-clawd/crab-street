// A match played on this machine: fixed ticks, smooth view, every event once.
import { DT } from '../constants.ts';
import { Phase } from '../types.ts';
import type { MatchConfig, MatchSession, MatchState, PlayerInput, SimEvent } from '../types.ts';
import { createBrain, think, type Brain } from './ai.ts';
import { cloneState, createMatch, emptyInput, lerpState, setControllers } from './state.ts';
import { step } from './step.ts';

/** `state` is the live simulation, for tests and debug tools; draw from view(). */
export interface LocalSession extends MatchSession { readonly state: MatchState; }
export function createLocalSession(config: MatchConfig, localSlots: number[]): LocalSession {
  const everyone = config.controllers.slice(), off = new Set<number>(), state = createMatch(config), before = cloneState(state), shown = cloneState(state);
  const brains: Brain[] = state.players.map((_, i) => createBrain(config, i)), human: (PlayerInput | undefined)[] = [], bots: (PlayerInput | undefined)[] = [];
  let queue: SimEvent[] = [], acc = 0, paused = false, left = false;
  const tick = (inputFor: (slot: number) => PlayerInput) => {
    cloneState(state, before); human.length = 0;
    for (const k of state.controls) human[k.slot] = localSlots.includes(k.slot) ? { ...inputFor(k.slot) } : emptyInput();
    for (let i = 0; i < state.players.length; i++) bots[i] = state.players[i].slot < 0 ? think(state, config, i, brains[i]) : undefined;
    const ev = step(state, config, human, bots); if (ev.length) queue.push(...ev);
  };
  return {
    config, online: false, localSlots, state,
    update(dt, inputFor) {
      if (paused || left) return; acc += Math.min(Math.max(dt, 0), .25);                  // a long stall slows the game rather than skipping it
      while (acc >= DT - 1e-9) { acc -= DT; tick(inputFor); } if (acc < 0) acc = 0;
    },
    view: () => lerpState(before, state, Math.min(1, acc / DT), shown),
    drain() { const q = queue; queue = []; return q; },
    get status() { return left || (state.phase === Phase.Over && state.phaseT > 60) ? 'ended' as const : 'live' as const; },
    ping: 0,
    setSlotActive(slot, on) { if (on) off.delete(slot); else off.add(slot); setControllers(state, config, everyone.filter(d => !off.has(d.slot))); },
    setPaused(p) { paused = p; },
    leave() { left = true; },
  };
}
