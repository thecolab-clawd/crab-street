// THE CONTRACT. Everything that crosses a module boundary is typed here.
// Additive changes are fine; renaming or removing fields needs the integrator.

export type Team = 0 | 1;

/* ------------------------------------------------ input */
export const BTN = {
  SPRINT: 1, PASS: 2, LOB: 4, SHOOT: 8, TACKLE: 16, SKILL: 32, SUPER: 64, POWERUP: 128,
  CLOSE: 256,   // hold: close control / jockey
  CALL: 512,    // shout for the ball (bots pass to you)
  SWITCH: 1024, // team controllers only: move control to another teammate (aim stick picks which)
  EMOTE: 2048,
} as const;
/** One tick of one player's intent. World-space: the client has already turned stick into world axes. All quantised so it survives the wire unchanged. */
export interface PlayerInput {
  mx: number; mz: number;     // move, -1..1 (quantised to 1/127)
  ax: number; az: number;     // aim / skill stick, -1..1. For SKILL this picks which move, relative to facing
  buttons: number;            // BTN bitmask, held state (the sim finds edges with prevButtons)
}

/* ------------------------------------------------ who controls whom
   Three separate ideas, never merge them:
   - DEVICE: a pad, keyboard or touch screen. Exists only in client/input and the runtime.
   - CONTROLLER ("slot"): a human in the match, numbered 0..5. A device is mapped to a slot by the runtime; online, a slot is a remote person.
   - BODY: a footballer, 0..PLAYERS-1. A slot owns one locked body (scope 'player') or a whole team with switching (scope 'team').
   Two 'team' slots may share a team (co-op): they can never hold the same body. */
export interface ControllerDef {
  slot: number; team: Team; scope: 'player' | 'team';
  body: number;               // locked body, or the starting body for 'team' scope
  name: string; color: string; // marker colour, distinct per human
  autoSwitch: 'off' | 'passes' | 'full'; // 'passes' = to my pass's receiver; 'full' = also sensible switching on defence
}
export interface ControlState {
  slot: number; body: number; // body controlled now
  next: number;               // who SWITCH would pick right now (HUD hint), -1 none
  hold: number;               // ticks during which auto-switch is suppressed after a manual switch or a tackle press
  mute: number;               // 0..4095: buttons that were down when control moved; ignored until released
  age: number;                // 0..600: ticks since control last moved
  seen: number;               // 0..255: bitmask of bodies visited by the current run of SWITCH presses
  want: number;               // 0..60: ticks in a row that a better placed defender has been waiting to be taken over
  coast: number;              // 0..60: after a switch nobody asked for, ticks the new body keeps its own line while the stick is held as it was
  hx: number; hz: number;     // -1..1, 1/127 steps: where the stick was at that switch
  prevButtons: number;
}

/* ------------------------------------------------ simulation state: plain numbers, JSON-safe, fully describes the match */
/** What a body is doing. The animator reads (act, actT, actDur, skill, actA). */
export const enum Act {
  Run = 0,        // idle, jog, sprint, dribble: derived from velocity and hasBall
  Pass, Lob, Shoot, Volley, Header, Bicycle, FullSend,
  Tackle, Slide, Stumble, Fall, GetUp,
  Skill,          // see skill id
  Trap,           // controlling a ball
  KeeperReady, KeeperDiveL, KeeperDiveR, KeeperJump, KeeperCatch, KeeperThrow, KeeperTea, // Tea = Dave is on his tea break
  Celebrate, Dejected, Emote, Shove, WallRun,
}
export interface PlayerState {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  face: number;               // yaw, radians. 0 looks along +x, PI/2 looks along +z
  act: Act; actT: number; actDur: number; // ticks in, total ticks (0 = open-ended). A first-time Pass, Lob, Shoot, Volley, Header or Bicycle starts below 0 and strikes on CONTACT[act], like any other kick
  actA: number;               // act parameter: kick/skill direction (yaw), the way a Stumble lurches (yaw), WallRun direction (yaw), or dive reach 0..1
  skill: number;              // index into SKILLS while act === Skill, else -1
  foot: number;               // 0 left, 1 right: foot that will strike
  charge: number;             // 0..1 shot/pass wind-up while the button is held
  stamina: number;            // 0..1
  prevButtons: number;
  cool: number;               // ticks until next tackle/skill
  noBall: number;             // ticks this player cannot regain the ball (after a kick or being beaten)
  held: number;               // power-up held: index into POWERUPS, -1 none
  fx: number; fxT: number;    // active effect (POWERUPS index, -1 none) and ticks left
  slot: number;               // derived from MatchState.controls: human slot controlling this body now, or -1 for a bot
  combo: number;              // tricks in the current chain
  input: PlayerInput;         // last input applied; clients extrapolate others with it
  buf: number;                // 0..4095: one BTN bit pressed early and waiting for the ball, 0 none
  bufT: number;               // 0..60: ticks the buffered press stays valid
  bufC: number;               // 0..1: charge of the buffered kick; for a chained SKILL, the move chosen / 32
  chargeBtn: number;          // 0..4095: BTN bit being charged (PASS, LOB or SHOOT), 0 none
  touch: number;              // 0..60: ticks until the next dribble touch
  seen: number;               // 0..2^32-1: two bits per skill, how often it paid heat since the last kick-off
  comboT: number;             // 0..600: ticks until the combo lapses
  react: number;              // 0..255: keepers, ticks since a shot was spotted. Outfielders: 1 while on the way to a first-time strike
  hit: number;                // 0..1: this tackle, skill or kick has already had its effect
  burst: number;              // 0..60: ticks left of the change of pace a finished trick earns
  meetT: number;              // 0..60: ticks until this body is next due to play the ball, 1 on the last tick before contact. 0 = nothing planned
  meetFoot: number;           // what plays it: 0 left foot, 1 right foot, 2 head. Holds after contact, until the next plan. A keeper about to save: 0 left hand, 1 right hand, 2 both, or his body
  meetY: number;              // 0..4: height of the ball at that contact, metres
}
export interface BallState {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  sx: number; sy: number; sz: number; // spin, rad/s
  owner: number;              // player index in control, -1 loose
  last: number; prev: number; // last and previous toucher
  target: number;             // intended receiver of a pass, or -1
  superT: number;             // ticks left of a FULL SEND flight, 0 otherwise
  superBy: number;
  wall: number;               // ticks since it last hit a wall (for wall-pass credit)
                              // (0..600)
  kind: number;               // 0 loose, 1 pass, 2 shot, 3 FULL SEND, 4 skill knock-on
  legs: number;               // -1..7: last body whose legs were tested by this kick, so each is rolled once
  tx: number; ty: number; tz: number; // where a pass or shot is meant to go. x -17..17, y 0..6, z -9..9
  flight: number;             // 0..240: planned length of a FULL SEND flight
}
export interface PickupState { kind: number; x: number; z: number; t: number; } // kind -1 = empty; t = ticks until spawn/despawn
export interface HazardState { kind: number; x: number; z: number; vx: number; vz: number; t: number; by: number; } // pavlova puddle, thrown jandal, sheep
export const enum Phase { Intro = 0, Kickoff, Play, Goal, Over }
export interface MatchState {
  tick: number; phase: Phase; phaseT: number;
  clock: number;              // ticks of play elapsed
  score: [number, number]; heat: [number, number];
  golden: boolean;            // next goal wins
  kickTeam: Team;
  scorer: number; assist: number; // -1..7: last goal, for celebration and replay. Scorer may be on the other team (own goal)
  stuck: number;              // 0..2000: ticks the ball has been going nowhere
  rng: number;
  controls: ControlState[];   // one per human controller in the match
  ball: BallState; players: PlayerState[]; pickups: PickupState[]; hazards: HazardState[];
  stats: PlayerStats[];       // same order as players
}
export interface PlayerStats { goals: number; assists: number; shots: number; tackles: number; megs: number; tricks: number; saves: number; passes: number; points: number; }

/** Things that happened during a tick: drives sound, particles, HUD pops, commentary, rumble. Never needed to rebuild state. */
export type EvKind =
  | 'whistle' | 'kickoff' | 'touch' | 'pass' | 'lob' | 'shot' | 'super' | 'superReady' | 'bounce' | 'wall' | 'cage' | 'post' | 'net'
  | 'goal' | 'save' | 'catch' | 'tackle' | 'slide' | 'fall' | 'shove' | 'skill' | 'nutmeg' | 'combo' | 'wallpass'
  | 'pickup' | 'power' | 'hazard' | 'tea' | 'bark' | 'emote' | 'over' | 'swap';
export interface SimEvent {
  k: EvKind; tick: number;
  p: number;                  // main player index, -1 none
  q: number;                  // second player (victim, receiver, assister), -1 none
  x: number; y: number; z: number;
  v: number;                  // strength 0..1, or points
  id: number;                 // skill / power-up / emote index, or team for goals
}

/* ------------------------------------------------ match configuration: fixed for the match */
export type Difficulty = 'kickabout' | 'street' | 'legend' | 'nightmare';
export type ModeId = 'first5' | 'timed' | 'panna' | 'golden' | 'training';
export interface MatchConfig {
  id: string; seed: number;
  mode: ModeId; target: number; seconds: number; // target 0 = no goal limit, seconds 0 = no clock
  court: CourtId; ball: string; difficulty: Difficulty;
  powerups: boolean; time: 'default' | 'alt';     // alt = the court's second lighting/weather
  teams: [TeamInfo, TeamInfo];
  lineup: LineupEntry[];      // PLAYERS long, same order as MatchState.players
  controllers: ControllerDef[]; // the humans. Empty = all bots. Online this list changes as people join and leave
  levels?: [Difficulty, Difficulty]; // per-team bot and keeper level; default: opponents use difficulty, a human's teammates are at least 'street'
  introTicks?: number;        // default 240, 0 skips the intro
  goalTicks?: number;         // default 300, 90 in training
}
export interface TeamInfo { name: string; short: string; kit: Kit; }
export interface Kit { primary: string; secondary: string; accent: string; pattern: 'plain' | 'hoops' | 'stripes' | 'sash' | 'halves' | 'checks' | 'fade' | 'splat'; crest: number; }
export interface LineupEntry { name: string; stats: Stats; look: Appearance; superId: string; celebration: string; keeper?: 'dave' | 'crab'; }
export interface Stats { pace: number; shot: number; pass: number; skill: number; tackle: number; body: number; } // 0..100

/* ------------------------------------------------ looks */
export type CourtId = 'krd' | 'bluff' | 'mill';
export interface Appearance {
  species: 'human' | 'crab' | 'dave';
  body: 'slim' | 'athletic' | 'stocky' | 'tall' | 'curvy';
  height: number;             // 0.9..1.1
  skin: string;               // hex
  head: number;               // face shape preset
  eyes: string; brows: string; nose: string; mouth: string; // cosmetic ids
  eyeColor?: string;          // iris, hex
  hair: string; hairColor: string; hairTip: string; beard: string;
  hat: string; glasses: string; mask: string;
  top: string; topColor: string; topColor2: string; topPattern: Kit['pattern']; // top colours are replaced by the team kit when useKit
  bottom: string; bottomColor: string; socks: string; sockColor: string;
  shoes: string; shoeColor: string; shoeColor2: string;
  wrist: string; neck: string; tattoo: string;
  useKit: boolean; number: number;
  sex?: 'm' | 'f';            // whose build and face; without it, 'curvy' is a woman and the rest are men
  mood?: Mood; age?: number; freckles?: number; // face at rest, 0..1 years, 0..1 freckles; all optional
}
export type Mood = 'easy' | 'cocky' | 'sleepy' | 'focused' | 'delighted' | 'warm' | 'gruff' | 'wry' | 'fierce' | 'weary';
export interface CosmeticItem { id: string; name: string; slot: CosmeticSlot; price: number; rarity: 0 | 1 | 2 | 3; blurb?: string; colors?: string[]; }
export type CosmeticSlot = 'hair' | 'beard' | 'hat' | 'glasses' | 'mask' | 'top' | 'bottom' | 'socks' | 'shoes' | 'wrist' | 'neck' | 'tattoo' | 'eyes' | 'brows' | 'nose' | 'mouth' | 'ball' | 'super' | 'celebration';
export interface RosterEntry { id: string; name: string; nick: string; from: string; bio: string; stats: Stats; look: Appearance; superId: string; celebration: string; price: number; /** 0 = owned from the start */ }

/* ------------------------------------------------ settings and saves */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  quality: Quality | 'auto'; resScale: number; fpsCap: 0 | 30 | 60 | 120; motionBlur: boolean; shake: number; camera: 'tele' | 'street' | 'chase'; camZoom: number;
  master: number; music: number; sfx: number; crowd: number; ui: number; mutedTracks: string[];
  rumble: boolean; assistAim: number; autoSwitch: 'off' | 'passes' | 'full'; bindings: Record<string, unknown>; glyphs: 'auto' | 'xbox' | 'playstation' | 'keyboard'; touchScale: number; touchLeft: boolean;
  mouseAim?: boolean; radar?: boolean; hints?: boolean; // optional so older saves still load
  inputDelay?: boolean; // online, slow line: steadier picture for slightly later response. See OnlineClient.inputDelay
  colorblind: 'off' | 'deutan' | 'protan' | 'tritan'; reducedMotion: boolean; bigText: boolean; playerMarkers: 'mine' | 'team' | 'all'; ballTrail: boolean;
}

/* ------------------------------------------------ sessions: the runtime plays any of these the same way */
export interface MatchSession {
  readonly config: MatchConfig;
  readonly online: boolean;
  /** Controller slots driven by this machine. Online: one. Solo: one. Two pads on one screen: two (up to six). */
  readonly localSlots: number[];
  /** Advance by real time. `inputFor(slot)` is sampled once per sim tick. */
  update(dtSeconds: number, inputFor: (slot: number) => PlayerInput): void;
  /** Smoothed state for drawing. Same object may be reused between frames; don't hold on to it. */
  view(): MatchState;
  /** Events since the last call, each delivered exactly once. */
  drain(): SimEvent[];
  readonly status: 'live' | 'reconnecting' | 'ended' | 'lost';
  readonly ping: number;
  /** Local only: hand a slot to the bots, or give it back (pad unplugged and the players chose to carry on). No-op online. */
  setSlotActive(slot: number, on: boolean): void;
  setPaused(p: boolean): void;  // no-op online
  leave(): void;
}

/* ------------------------------------------------ client views: what each visual module gives the runtime */
import type * as THREE from 'three';
export interface CharacterView {
  readonly root: THREE.Object3D;
  /** Drive from the sim. Pose is a pure-ish function of state plus a little smoothing; must cope with jumps in state (netcode, replays). */
  update(p: PlayerState, ball: BallState, dt: number, time: number): void;
  /** Menus: loop a named idle/celebration/emote with no sim behind it. */
  play(name: string, dt: number, time: number): void;
  setLook(look: Appearance, kit: Kit | null): void;
  setLod(level: 0 | 1 | 2): void;
  /** How far the drawn body has left the spot it was put on, in the world: friends close the last stride to a scorer by themselves. */
  drift?(out: Float32Array, at: number): void;
  /** World position of a named point, for effects and nameplates. */
  anchor(name: 'head' | 'footL' | 'footR' | 'handL' | 'handR' | 'chest', out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}
export interface BallView { readonly root: THREE.Object3D; update(b: BallState, dt: number): void; dispose(): void; }
export interface CourtView {
  readonly root: THREE.Object3D;
  /** Ambient life: crowd, water, signs. excitement 0..1 comes from the runtime. */
  update(dt: number, time: number, excitement: number, s: MatchState | null): void;
  onEvent(e: SimEvent): void;
  /** Suggested framing and light for this court. */
  readonly look: { exposure: number; bloom: number; fog: number; sun: THREE.Vector3; grade: { lift: [number, number, number]; gamma: [number, number, number]; gain: [number, number, number]; saturation: number; }; };
  /** Fly-through used by the intro and the menus. t 0..1 */
  flyby(t: number, cam: THREE.PerspectiveCamera): void;
  dispose(): void;
}
