// The air the match cameras may use on the court being shown. Everything a court builds that is taller than the sight lines stays
// outside this box, and the cameras stay inside it, so scenery can never come between the lens and the play. test/sight.test.ts checks both halves.
export interface Room { /** Furthest the lens may go past the ends, out over the near side, and over the far side. Metres from the centre spot. */ x: number; near: number; far: number; /** Highest it may rise: a ceiling, where there is one. */ top: number }
/** Used when no court has said otherwise. */
export const OPEN: Room = { x: 20, near: 24, far: 8.1, top: 40 };
/** One stage, one court on it: the stage writes this whenever the court changes. */
export const ROOM: Room = { ...OPEN };
