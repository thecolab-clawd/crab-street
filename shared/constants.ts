// World units are metres. x runs goal to goal, z across the pitch, y up. Origin is the centre spot.
export const TICK = 60;                 // sim ticks per second
export const DT = 1 / TICK;
export const TEAM_SIZE = 3;             // outfielders a side; change this for bigger games
export const TEAMS = 2;
export const OUTFIELD = TEAM_SIZE * TEAMS;
export const PLAYERS = OUTFIELD + TEAMS; // index 0..OUTFIELD-1 outfield (team 0 first), then keeper 0, keeper 1
export const teamOf = (i: number) => (i < OUTFIELD ? (i / TEAM_SIZE) | 0 : i - OUTFIELD) as 0 | 1;
export const isKeeper = (i: number) => i >= OUTFIELD;
export const attackDir = (team: number) => (team === 0 ? 1 : -1); // team 0 attacks +x
export const PITCH = { halfL: 15, halfW: 8.5, wallH: 1.2, cageH: 5.5, cornerR: 2.2, goalHalfW: 1.9, goalH: 2.05, goalD: 1.1, postR: 0.06 };
export const BALL_R = 0.13;             // slightly oversize so it reads on a phone
export const PLAYER_R = 0.36;
export const PLAYER_H = 1.8;
export const GRAVITY = 15;              // a touch heavier than real; street balls stay low
export const HEAT_MAX = 100;            // the meter. Full = FULL SEND available
