// The seam between the interface and the rest of the app.
// UI calls AppApi. The runtime (client/game, client/main.ts) implements it; the net owner supplies `online`.
// The runtime calls UiHandle. Additive changes only, please.
import type {
  Appearance, CourtId, Kit, MatchConfig, MatchState, Settings, SimEvent, Stats, Team,
} from '../../shared/types.ts';
import type { TrackId } from '../audio/tracklist.ts';
import type { UiSound } from '../audio/index.ts';
import type { Screen, Shell } from './shell.ts';
import type { InputManager } from '../input/index.ts';

/* ------------------------------------------------ page layers
   index.html stacks three things: #back (posters and type BEHIND the 3D), canvas#game, #ui (in front).
   In menus the canvas must be cleared to transparent so characters stand between the two paper layers.
   If the renderer cannot do alpha, paint `StageShot.backdrop` instead: it is the flat ink colour of that poster. */

/** CSS pixels, relative to the viewport. */
export interface Region { x: number; y: number; w: number; h: number; }
export interface StageCharacter {
  key: string;                 // stable id: keep the same CharacterView while the key stays the same
  look: Appearance;
  kit: Kit | null;             // null = own clothes
  pose: string;                // a PLAYS name; unknown names fall back to an idle
  region: Region;              // fit the character into this box, feet on the bottom edge. May overlap other regions
  frame: 'full' | 'bust';      // whole body, or head and chest
  yaw: number;                 // radians, 0 = facing the viewer. Changes should ease
  dim?: boolean;               // draw as a flat dark silhouette (locked)
  z?: number;                  // higher = in front when regions overlap
}
export interface StageShot { characters: StageCharacter[]; backdrop: string; }

export interface SlotDevice { slot: number; deviceId: string; }

/** The slice of client/audio the menus use. The `audio` object already has this shape. */
export interface AudioHooks {
  /** Call from the first user gesture of any kind; safe to call again. */
  unlock(): void;
  ui(name: UiSound): void;
  menuMusic(): void;
  /** Plays a short preview; null stops it and returns to menu music. */
  preview(id: TrackId | null): void;
}

/* ------------------------------------------------ online */
export interface OnlineOptions {
  mode: MatchConfig['mode']; target: number; seconds: number;
  court: CourtId; time: MatchConfig['time']; ball: string;
  difficulty: MatchConfig['difficulty']; powerups: boolean;
  open: boolean;               // quick match may drop people in
  format?: 'crew' | 'duel';    // six people with a body each, or two people with a team each. Fixed when the room is made
}
/** What one person brings to a match. Stats are looked up from characterId by the server, never trusted from here. */
export interface OnlinePlayer { name: string; characterId: string; look: Appearance; superId: string; celebration: string; autoSwitch?: Settings['autoSwitch']; }
export interface LobbySeat extends OnlinePlayer {
  seat: number;                // crew: 0..5 = body index, 0-2 team 0, 3-5 team 1. duel: 0..1 = team
  slot: number;                // controller slot once the match starts
  ready: boolean; host: boolean; you: boolean; connected: boolean;
  ping: number; color: string;
}
export type LobbyPhase = 'connecting' | 'searching' | 'lobby' | 'starting' | 'playing' | 'results' | 'closed';
export interface LobbyState {
  phase: LobbyPhase;
  code: string;                // four letters, no vowels or lookalikes
  seats: (LobbySeat | null)[]; // six long (two in a duel), null = a bot will play it
  mySeat: number;
  teams: [{ name: string; short: string; kit: Kit }, { name: string; short: string; kit: Kit }];
  options: OnlineOptions;
  countdown: number;           // seconds to kick-off while 'starting', else 0
  ping: number;                // ms, -1 unknown
  error: OnlineError | null;
  format?: 'crew' | 'duel';
  locked?: boolean;            // nobody new gets in
  quick?: boolean;             // made by quick match: its host cannot kick or lock
  forfeit?: Team | null;       // who won because the other side left. Overrules the score
  claim?: number;              // duel, opponent gone: seconds until claimWin() works, 0 = now, -1 = nothing to claim
  autoStart?: number;          // quick match: seconds until it kicks off by itself. In 'results', seat.ready means voted for a rematch
}
export type OnlineError = 'not-found' | 'full' | 'full-duel' | 'locked' | 'busy' | 'offline' | 'lost' | 'version' | 'kicked';
export type OnlineEvent =
  | { t: 'state'; state: LobbyState }
  | { t: 'chat'; seat: number; phrase: number }        // index into QUICK_CHAT
  | { t: 'joined' | 'left'; name: string; team: Team };
export interface OnlineApi {
  /** null until a room is entered, and again after leave(). */
  readonly state: LobbyState | null;
  on(cb: (e: OnlineEvent) => void): () => void;
  createRoom(me: OnlinePlayer, options: OnlineOptions): void;
  joinRoom(code: string, me: OnlinePlayer): void;
  quickMatch(me: OnlinePlayer, format?: 'crew' | 'duel'): void;
  leave(): void;
  /** Move to an empty seat; ignored if taken. Changing team is moving to a seat on the other side. */
  setSeat(seat: number): void;
  setLook(me: OnlinePlayer): void;
  setReady(ready: boolean): void;
  setOptions(o: Partial<OnlineOptions>): void;         // host only
  start(): void;                                       // host only
  rematch(): void;
  /** Preset phrases only. There is no free text anywhere in the game. */
  chat(phrase: number): void;
  shareUrl(): string;
  claimWin?(): void;
  toLobby?(): void;            // host, from results
  kick?(seat: number): void;   // host of a private room, between matches
  setLocked?(on: boolean): void; // host of a private room
  readonly canResume?: boolean; resume?(): void; // after a page reload
}

/* ------------------------------------------------ what the UI needs from the app */
export interface AppApi {
  readonly input: InputManager;
  readonly audio: AudioHooks;
  readonly online: OnlineApi;
  /** Optional camera and voice (client/rtc). The lobby and the online pause menu each show one entry when this exists.
      screen: () => facecamScreen(shell, fc); faces: el => fc.view.attach(el). */
  readonly facecam?: { label(): string; screen(shell: Shell): Screen; faces?(el: HTMLElement | null): void };

  /** Local match. Resolves once the court is up and the intro may play; the UI shows its loading card until then.
      Every controller in config.controllers has exactly one entry in `devices`. */
  startMatch(config: MatchConfig, devices: SlotDevice[]): Promise<void>;
  /** Pause menu actions. pause/resume are also how the UI freezes the sim while a pad is missing. No-ops online except quit. */
  pause(): void;
  resume(): void;
  restart(): void;
  /** Tear the match down and go back to menu rendering. For online matches the UI calls online.leave() itself. */
  quit(): void;
  /** Stop drawing a finished match and go back to menu rendering, but stay in the online room. Without it, online results sit on top of the match. */
  endMatch?(): void;
  /** Point a slot at another device, or null to hand it to the bots. */
  setSlotDevice(slot: number, deviceId: string | null): void;

  /** Menu 3D. Called on every layout change with the full list; null clears it. Reuse views by key. */
  showCharacters(shot: StageShot | null): void;
  /** Slow fly-through behind the interface; null for none. Characters, if any, are drawn on top. */
  showCourt(id: CourtId | null, time?: MatchConfig['time']): void;
  /** Play a celebration once on a character currently shown, then return to its pose. */
  previewCelebration(key: string, celebration: string): void;

  /** Called after every settings change, already saved. */
  settingsChanged(s: Settings, changed: (keyof Settings)[]): void;
  /** Optional training help: top up a team's heat so FULL SEND can be taught without a five minute warm-up. */
  fillHeat?(team: Team): void;
}

/* ------------------------------------------------ what the runtime calls on the UI */
/** World to screen. Writes CSS pixels into out; returns false when the point is behind the camera. */
export type Project = (x: number, y: number, z: number, out: { x: number; y: number }) => boolean;
export interface HudContext {
  /** Online: 'reconnecting' or a ping shows a warning. Local sessions can leave this out. */
  online?: boolean; ping?: number; status?: 'live' | 'reconnecting' | 'ended' | 'lost';
  /** True while a replay or intro camera owns the screen: tags, arrows and panels hide. */
  cinematic?: boolean;
}
export interface Hud {
  /** Every rendered frame. Writes to the DOM only when something changed. */
  update(state: MatchState, config: MatchConfig, localSlots: readonly number[], dt: number, project: Project, ctx?: HudContext): void;
  onEvent(e: SimEvent, state: MatchState, config: MatchConfig, localSlots: readonly number[]): void;
  /** It happened, but say nothing: only the first-match tips need to know. */
  learned?(e: SimEvent, state: MatchState, config: MatchConfig, localSlots: readonly number[]): void;
  /** The one big word of a goal, for the beat before the film unit cuts in, and the score jumping. */
  scored?(e: SimEvent, state: MatchState, config: MatchConfig): void;
  setVisible(v: boolean): void;
  /** Quick-chat bubble over a body. */
  chat(body: number, phrase: number): void;
}
export interface UiHandle {
  readonly hud: Hud;
  /** Every animation frame, after input.update(now). Handles menu input, focus and the pause button. */
  update(dt: number): void;
  /** Call when a match becomes visible. startMatch does this for local games; the runtime must call it for online ones. */
  matchStarted(config: MatchConfig, devices: readonly SlotDevice[], online: boolean): void;
  /** Full time and celebrations done: show results. */
  matchOver(state: MatchState, config: MatchConfig): void;
  /** Loading progress 0..1 with a label, shown on the title and match loading cards. */
  progress(v: number, label?: string): void;
  /** Something broke and the player should know. Goes back to the main menu when dismissed. */
  fatal(message: string): void;
  toast(message: string, color?: string): void;
  /** Open the pause menu, as if the player had asked. Does nothing outside a match or when a menu is already up. */
  pause?(): void;
  /** True while a menu wants all input: the runtime should feed neutral input to the sim. */
  readonly blocking: boolean;
}

/** Look plus the bits that ride along with it, as used by line-ups. */
export interface Fighter { id: string; name: string; look: Appearance; stats: Stats; superId: string; celebration: string; }
