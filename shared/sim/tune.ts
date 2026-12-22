// Every number that decides how the game feels. Units: metres, seconds, ticks where stated.
import type { Difficulty } from '../types.ts';

export const MOVE = {
  jog: 5.3, sprint: 7.6, jockey: 3.9, close: 3.7, paceScale: .11,   // pace stat moves top speed by +-11%
  ballSlow: .93, chargeSlow: .84,
  accLow: 40, accHigh: 21,        // m/s2 available at a standstill and at sprint: this is where momentum lives
  brake: 26, turnLow: 17, turnHigh: 9.5,                             // rad/s the body can yaw
  drain: 1 / 9, regen: 1 / 6.5, tired: .2,                           // stamina per second; below `tired` sprint fades out
  receiveAssist: .55,             // how much a pass receiver is steered onto the ball when the stick disagrees
};
export const DRIB = {
  // [ticks between touches, lead distance at the next touch]
  close: [8, .4], jog: [13, .5], sprint: [20, .82], still: [10, .42],
  drag: 3.4, dragSprint: 2.4,                      // the push fades like this, so the ball darts ahead then the runner catches it
  reach: 1.05, stretch: 1.5, lose: 2.1, minGap: .3, maxPush: 15,
  poke: .43, pokeEdge: .22,        // a defender this near the ball, and this much nearer than its owner, just takes it
};
export const BALL = {
  bounce: .6, wall: .74, cage: .38, post: .7, body: .32, roll0: 1.15, rollK: .32, air: .07, magnus: .0105, spinAir: .55, spinRoll: 3.5,
  stepLen: .07, settle: .9,
};
export const TOUCH = { reach: .62, receiver: .85, opp: .46, height: 1.45, heightOpp: 1.1, hard: 17, hardOpp: 13.5, strike: 1.0, grace: 22, block: .42, strikeH: 2.35, moonH: 3.5, buffer: 8, bufferTarget: 22 };
export const PASS = {
  arrive: 6.4, arriveHard: 12.5, minSpeed: 7, maxSpeed: 21, chargeTicks: 24, contact: 2, dur: 14, lobContact: 3, lobDur: 18,
  stickPull: .16, maxPull: .16, cone: 1.25, lead: .92, err: .035,
};
export const SHOT = {
  chargeTicks: 38, contact: 5, dur: 24, min: 15.5, max: 26.5, statSpeed: .09, place: 1.52, err: .034, errOver: .05, errRun: .022, errTurn: .035, errPress: .02,
  curl: 9, finesse: 13, finesseSpeed: .82, driven: 1.05, gumboot: 1.35, first: 1.04, volley: 1.1, header: .66, bicycle: 1.05,
};
export const SEND = { windup: 36, speed: 27, minTicks: 24, block: .13, save: .05, tackledLoss: .5, dur: 58 };
export const TACKLE = {
  dur: 22, from: 3, to: 10, reach: .82, lunge: 6.8, cool: 14, missCool: 24, behind: .34, win: .66,
  slideDur: 40, slideFrom: 3, slideTo: 22, slideSpeed: 9.2, slideReach: .85, slideMiss: 16,
  shoveDur: 16, shoveReach: 1.0, shoveCool: 40, stun: 16, beaten: 30, fall: 46, getUp: 22,
};
export const HEAT = {
  meg: 14, tackle: 5, slide: 5, wallpass: 6, volley: 8, bicycle: 16, header: 4, beat: 5, goal: 6, concede: 10, pass: .7, save: 4,
  rep: [1, .55, .3, .12], idle: .4, combo: .12, comboTicks: 420, trickScale: 1, perSecond: .4,
};
export const MEG = { gap: .14, open: .5, jockey: .12, tackling: 1, panna: .82, pannaJockey: .32, push: 7.8, slow: .7, stun: 32 };
export const KEEPER = {
  speed: 5.2, rush: 6.6, out: 1.5, outFar: 2.6, reach: 2.05, hands: .36, body: .42, diveSpeed: 6.4, diveDur: 44, hold: 34, holdMax: 120,
  catchSpeed: 17.5, box: 3.6, slip: .06, tiredAfter: 5 * 3600, // after this much play they get slower, so no match lasts for ever
};
export const POWER = {
  first: 420, gapMin: 480, gapRand: 420, life: 1100, radius: .8, max: 2,
  coffee: 1.17, magnetPull: 11, magnetR: 3.6, jandalSpeed: 15, jandalLife: 75, pavR: .8, pavLife: 900, sheepSpeed: 2.6, sheepR: .45,
};
export const CTRL = { manualHold: 45, tackleHold: 30, autoHold: 30, cycle: 55, defMargin: 2.6, defFar: 3.6 };
export const FLOW = { intro: 240, kickoff: 54, goal: 300, goalTraining: 90, stuckLoose: 170, stuckOwned: 600 };

export interface Level {
  react: number;      // ticks to notice that the ball changed hands
  decide: number;     // ticks between decisions on the ball
  err: number;        // aim noise in radians
  tackle: number;     // chance per decision tick to go in when the ball is exposed
  rash: number;       // chance of going in when it is not
  read: number;       // chance to see through a skill move
  trick: number; sprint: number; press: number; // appetite for tricks, willingness to run, gap kept to the carrier (m)
  mistake: number;    // chance to pick a worse option than the best
  shoot: number;      // xG at which a shot looks good enough
  gkReact: number; gkErr: number; // keeper: ticks before a dive, metres of misjudgement
}
export const LEVELS: Record<Difficulty, Level> = {
  kickabout: { react: 28, decide: 32, err: .19, tackle: .011, rash: .007, read: .1, trick: .12, sprint: .28, press: 2.5, mistake: .46, shoot: .2, gkReact: 20, gkErr: .55 },
  street: { react: 15, decide: 18, err: .085, tackle: .032, rash: .005, read: .3, trick: .25, sprint: .75, press: 1.45, mistake: .16, shoot: .15, gkReact: 14, gkErr: .28 },
  legend: { react: 9, decide: 11, err: .04, tackle: .06, rash: .003, read: .55, trick: .35, sprint: .95, press: 1.2, mistake: .06, shoot: .15, gkReact: 12, gkErr: .2 },
  nightmare: { react: 4, decide: 6, err: .015, tackle: .09, rash: .001, read: .85, trick: .42, sprint: 1, press: 1, mistake: .01, shoot: .15, gkReact: 8, gkErr: .08 },
};
