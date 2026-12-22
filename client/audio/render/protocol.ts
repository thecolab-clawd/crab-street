import type { SfxGroup } from '../sfx/groups.ts';
import type { TrackId } from '../tracklist.ts';
/** Messages to the renderer. `gen` is a ticket: answers for an old ticket are ignored. */
export type ToCore =
  | { t: 'init'; rate: number; lite: boolean }
  | { t: 'track'; gen: number; id: TrackId; flat: boolean }
  | { t: 'bar'; gen: number; bar: number; prev: number }
  /** The new track is playing: forget any other. */
  | { t: 'drop'; keep: number }
  | { t: 'jingle'; name: string }
  | { t: 'sfx'; group: SfxGroup };
export type FromCore =
  | { t: 'track'; gen: number; id: TrackId; bars: number; loopBar: number; hookBar: number; barLen: number; bpm: number }
  | { t: 'progress'; gen: number; done: number; bytes: number; ms: number; complete: boolean }
  /** [low, grooveL, grooveR, hypeL, hypeR] or [L, R] when flat; null where silent. */
  | { t: 'bar'; gen: number; bar: number; ch: (Float32Array | null)[] }
  | { t: 'sting'; gen: number; ch: Float32Array[]; rate: number }
  | { t: 'jingle'; name: string; ch: Float32Array[]; rate: number }
  | { t: 'sfx'; name: string; i: number; ch: Float32Array[]; rate: number; loop: boolean }
  | { t: 'sfxDone'; group: SfxGroup; ms: number };
