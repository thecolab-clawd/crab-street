// AUDIO entry point. Stub: full interface, no sound yet.
import type { CourtId, MatchConfig, MatchState, Settings, SimEvent } from '../../shared/types.ts';
import { TRACKS, type TrackId } from './tracklist.ts';
export { TRACKS };
/** Where the ears are. (rx, rz) is the camera's right-hand direction on the ground; `me` is the local player's index, if any. */
export interface Listener { x: number; y: number; z: number; rx: number; rz: number; me?: number; }
export type UiSound = 'move' | 'select' | 'back' | 'error' | 'unlock' | 'coin' | 'countdown' | 'go' | 'ready' | 'toggle' | 'tear';
export type Jingle = 'win' | 'lose' | 'draw' | 'intro' | 'unlock';
export type MusicMode = 'play' | 'paused' | 'replay';
export const audio = {
  unlock(): void {},
  applySettings(_s: Settings): void {},
  menuMusic(): void {},
  matchMusic(_court: CourtId): void {},
  stopMusic(): void {},
  setIntensity(_v: number): void {},
  setMode(_m: MusicMode): void {},
  setListener(_l: Listener): void {},
  onEvent(_e: SimEvent, _s: MatchState, _c: MatchConfig, _l?: Listener): void {},
  update(_dt: number, _s: MatchState | null, _excitement: number, _c?: MatchConfig): void {},
  ui(_name: UiSound): void {},
  jingle(_name: Jingle): void {},
  preview(_id: TrackId | null): void {},
};
