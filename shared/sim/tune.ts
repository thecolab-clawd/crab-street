// Every number that decides how the game feels. Units: metres, seconds, ticks where stated.
import { Act } from '../types.ts';
import type { Difficulty } from '../types.ts';

export const MOVE = {
  jog: 5.3, sprint: 7.6, jockey: 3.9, close: 3.7, paceScale: .11,   // pace stat moves top speed by +-11%
  ballSlow: .93, chargeSlow: .84,
  accLow: 38, accHigh: 16,        // m/s2 available at a standstill and at sprint: this is where momentum lives
  brake: 26, change: 24, turnLow: 17, turnHigh: 9.5,                             // rad/s the body can yaw
  drain: 1 / 9, regen: 1 / 6.5, tired: .2,                           // stamina per second; below `tired` sprint fades out
  burst: 1.16, burstAcc: 1.6,     // the change of pace after a trick that came off
  receiveAssist: .55,             // how much a pass receiver is steered onto the ball when the stick disagrees
};
export const DRIB = {
  // [ticks between touches, lead distance at the next touch]
  close: [15, .42], jog: [19, .57], sprint: [21, .92], still: [10, .42],
  drag: 3.4, dragSprint: 2.4,                      // the push fades like this, so the ball darts ahead then the runner catches it
  reach: .92, stretch: 1.3, lose: 2.1, kick: .98, fetch: 20, minGap: .3, maxPush: 15,
  turn: 4.4, turnSkill: 1.2, turnClose: 1, hook: .7,         // asked to turn or stop, the ball carries on for this many ticks while a foot gets round it
  poke: .3, pokeEdge: .36,        // a defender this near the ball, and this much nearer than its owner, just takes it
};
export const BALL = {
  bounce: .6, wall: .74, cage: .38, post: .7, body: .32, roll0: 1.15, rollK: .32, air: .07, magnus: .0105, spinAir: .55, spinRoll: 3.5,
  stepLen: .07, settle: .9,
};
export const TOUCH = { reach: .62, receiver: .85, opp: .46, height: 1.45, heightOpp: 1.1, heightHung: .5, window: 2.4, hard: 17, hardOpp: 13.5, take: .5, grace: 40, block: .42, strikeH: 2.35, moonH: 3.7, wallH: 3, buffer: 8, bufferTarget: 40 };
export const PASS = {
  arrive: 7, arriveHard: 12.5, minSpeed: 7, maxSpeed: 21, chargeTicks: 24, contact: 2, dur: 14, lobContact: 3, lobDur: 18,
  stickPull: .16, maxPull: .16, cone: 1.25, lead: 1, through: 2, err: .035,
};
export const SHOT = {
  chargeTicks: 38, contact: 5, dur: 24, min: 15.5, max: 26.5, statSpeed: .09, place: 1.52, err: .034, errOver: .05, errRun: .022, errTurn: .035, errPress: .02,
  hang: .42, hangR: 2.6,           // a cross to someone in shooting range sits up: share of gravity it loses near him
  curl: 9, finesse: 13, finesseSpeed: .82, driven: 1.05, gumboot: 1.35, first: 1.04, volley: 1.02, header: .57, bicycle: 1.05,
};
export const SEND = { windup: 36, speed: 27, minTicks: 24, block: .36, save: .08, tackledLoss: .5, dur: 58 };
export const TACKLE = {
  turn: .34, gain: 2.4,            // a lunge builds over a few ticks: rad and m/s a body may gain in each
  dur: 22, from: 3, to: 11, reach: .82, lunge: 6.8, cool: 14, missCool: 40, behind: .34, win: .66,
  slideDur: 40, slideFrom: 3, slideTo: 22, slideSpeed: 9.2, slideReach: .85, slideMiss: 26,
  missStun: 20, shoveDur: 16, shoveReach: 1.0, shoveCool: 40, stun: 16, beaten: 30, fall: 46, getUp: 22,
};
export const HEAT = {
  meg: 22, tackle: 7, slide: 7, wallpass: 10, wallrun: 14, volley: 14, bicycle: 24, header: 8, beat: 10, goal: 8, concede: 20, pass: 1.6, save: 6,
  rep: [1, .55, .3, .12], idle: .4, combo: .12, comboTicks: 420, trickScale: 1.35, perSecond: .14, gain: .21,
  behind: .8, behindMax: 3,      // the crowd likes a comeback: extra a second for each goal a side is down, up to this many. The meter is the only thing that ever leans
};
/** Finishing a trick inside its last part flows straight into the next move or kick. */
export const CHAIN = { from: .66, keep: 16, burst: 24, beaten: 42, wrong: 27 };
export const WALL = { near: 1.7, kick: 1.2, dur: 28, hop: 3.3, speed: 7.2, burst: 28 };
/** Bodies: no closer than core, slip while one is being beaten or is down. Friends keep `own` apart if they can, and so do opponents with no ball between them (`foe`; closer to it than `duel` they may fight). */
export const SPACE = { core: .8, slip: .6, step: .07, own: 1.8, push: 16, foe: 1.4, ease: 12, duel: 1.3 };
export const MEG = { gap: .14, open: .5, jockey: .12, tackling: 1, shuffle: 2.1, push: 7.8, slow: .7, stun: 32 };
export const KEEPER = {
  speed: 5.2, rush: 6.6, out: 1.5, outFar: 2.6, outAlone: 3.5, reach: 2.05, hands: .3, body: .36, arm: .22, arms: .75, stand: .55, early: .2, cue: .5, ahead: 24, diveSpeed: 6.2, diveDur: 44, hold: 34, holdMax: 120,
  catchSpeed: 17.5, box: 3.6, slip: .035, tiredAfter: 5 * 3600, // after this much play they get slower, so no match lasts for ever
};
export const POWER = {
  first: 420, gapMin: 480, gapRand: 420, life: 1100, radius: .8, max: 2,
  coffee: 1.27, magnetPull: 11, magnetR: 3.6, jandalSpeed: 14, jandalLife: 50, jandalTrip: 26, tea: 48, heavy: 31, heavySlip: .55, boots: .28, pavR: .95, pavLife: 900, sheepSpeed: 2.2, sheepTrot: 3.9, sheepAcc: 9, sheepTrip: 4.6, sheepLife: 310, sheepR: .45,
};
export const CTRL = { manualHold: 60, tackleHold: 36, autoHold: 50, cycle: 55, defMargin: 3, defFar: 4.4, want: 12, wantBusy: 34, wantLost: 5, coast: 14 };
export const FLOW = { intro: 240, kickoff: 54, goal: 300, goalTraining: 90, stuckLoose: 170, stuckOwned: 600 };

/** Ticks from the start of an act to the moment the ball is struck. The animator reads this too. A first-time strike starts below zero and arrives here on the tick. */
export const CONTACT: Record<number, number> = { [Act.Pass]: PASS.contact, [Act.Lob]: PASS.lobContact, [Act.Shoot]: SHOT.contact, [Act.Volley]: SHOT.contact, [Act.Header]: SHOT.contact, [Act.Bicycle]: SHOT.contact, [Act.FullSend]: SEND.windup };
/** Hitting it without stopping it. Spots are where the ball should be: metres ahead of the body and out to the side of the foot. */
export const STRIKE = {
  shot: [.66, .12], volley: [.66, .12], pass: [.42, .12], head: [.38, 0], bike: [.4, .1], brow: 1.66, low: .42, over: 1.15, back: 1.75,   // measured on the animated foot, not guessed
  min: { [Act.Pass]: 4, [Act.Lob]: 5, [Act.Shoot]: 6, [Act.Volley]: 10, [Act.Header]: 10, [Act.Bicycle]: 18 } as Record<number, number>,   // shortest wind-up, ticks. Later than that he traps it instead
  max: { [Act.Pass]: 8, [Act.Lob]: 9, [Act.Shoot]: 12, [Act.Volley]: 16, [Act.Header]: 16, [Act.Bicycle]: 24 } as Record<number, number>,
  dur: { [Act.Pass]: PASS.dur, [Act.Lob]: PASS.lobDur, [Act.Shoot]: SHOT.dur, [Act.Volley]: SHOT.dur, [Act.Header]: SHOT.dur, [Act.Bicycle]: 44 } as Record<number, number>,
  spring: 6, springy: 7.8,        // m/s he can leave the ground at, and in moon boots
  acc: 24, slack: .16, bend: 8, tol: .4, nudge: .6,   // m/s2 of adjusting, metres forgiven, and how much the ball helps at the end
};

/** Help for people against bots, 0..1, by what they chose to play against; `pair` is added when two of them share a team. */
export const ASSIST = {
  level: { kickabout: .65, street: .65, legend: .38, nightmare: .15 } as Record<Difficulty, number>, pair: { kickabout: .1, street: .15, legend: .42, nightmare: .25 } as Record<Difficulty, number>,
  early: 1, earlyFor: 3600,                      // bots are gentler still in the first minute, fading out
  aim: .55, corner: .7, tackle: .2, reach: .16, miss: .5, poke: .1, press: .5, gap: .5, wild: .8, keeper: .22, dozy: .36, fumble: .12,
};

/** Bots without the ball are patient, and with it take a breath: ticks. */
export const DEFEND = { patience: 170, settle: 60 };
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
  kickabout: { react: 32, decide: 36, err: .24, tackle: .007, rash: .004, read: .05, trick: .1, sprint: .2, press: 2.9, mistake: .5, shoot: .24, gkReact: 24, gkErr: .75 },
  street: { react: 15, decide: 18, err: .085, tackle: .032, rash: .005, read: .3, trick: .25, sprint: .75, press: 1.75, mistake: .16, shoot: .27, gkReact: 12, gkErr: .17 },
  legend: { react: 9, decide: 11, err: .04, tackle: .06, rash: .003, read: .55, trick: .35, sprint: .95, press: 1.5, mistake: .06, shoot: .25, gkReact: 10, gkErr: .13 },
  nightmare: { react: 4, decide: 6, err: .015, tackle: .09, rash: .001, read: .85, trick: .42, sprint: 1, press: 1.3, mistake: .01, shoot: .24, gkReact: 8, gkErr: .07 },
};
