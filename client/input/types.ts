// Devices only. Nothing in client/input knows how many humans are playing or who controls which footballer.
import type { PlayerInput } from '../../shared/types.ts';

export type DeviceKind = 'pad' | 'keyboard' | 'touch';
export type Family = 'xbox' | 'playstation' | 'generic' | 'keyboard' | 'touch';
export interface DeviceInfo {
  id: string;            // 'pad0'.. (gamepad index), 'kb1' (full layout), 'kb2' (compact layout), 'touch'
  kind: DeviceKind; family: Family;
  name: string;          // friendly: 'DualSense', 'Xbox pad 2', 'Keyboard'
  connected: boolean;
  raw: string;           // the browser's id string; used to recognise the same pad coming back on another index
}

/** Things a player can do in a match. Bindings map these to buttons or keys. */
export const ACTIONS = ['pass', 'shoot', 'lob', 'super', 'switch', 'power', 'sprint', 'close', 'stepover', 'emoteU', 'emoteR', 'emoteD', 'emoteL', 'pause'] as const;
export type Action = typeof ACTIONS[number];
/** Extra keyboard actions: movement keys and the skill key (held direction picks the move). */
export const KEY_MOVES = ['up', 'down', 'left', 'right', 'skill'] as const;
export type KeyAction = Action | typeof KEY_MOVES[number];

export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'alt' | 'alt2' | 'tabL' | 'tabR' | 'start' | 'any';
export interface MenuEvent { device: string; k: MenuKey; repeat: boolean; /** This press pauses a running match. Nothing else about an event may: what a key means in menus says nothing about play. */ pause?: boolean; }

/** Glyph names on top of the actions: menu buttons and whole sticks. */
export type GlyphName = KeyAction | 'ok' | 'back' | 'alt' | 'alt2' | 'tabL' | 'tabR' | 'start' | 'move' | 'aim' | 'dpad' | 'navLR';

export interface ViewInfo {
  /** Direction the camera looks, flat on the ground, same convention as PlayerState.face: 0 = +x, PI/2 = +z. */
  yaw: number;
  /** Where the controlled body is on screen, CSS px. Only needed for mouse aim. */
  sx?: number; sy?: number;
}
export interface ReadContext { hasBall: boolean; scope: 'player' | 'team'; superReady: boolean; /** The other side owns the ball. Decides tackle or first-time shot; when missing, no ball counts as defending. */ defending?: boolean; /** holding a power-up (touch button) */ held?: boolean; }

export type InputChange =
  | { t: 'connected' | 'disconnected' | 'reconnected'; device: DeviceInfo }
  | { t: 'last'; device: DeviceInfo }              // global prompts should redraw
  | { t: 'bindings'; device: DeviceInfo };         // save settings, redraw prompts
export interface RebindResult { ok: boolean; /** action that took the old button because it was using the new one */ swapped?: KeyAction; reason?: 'cancelled' | 'reserved' | 'gone'; }

export interface InputManager {
  /** Once per frame: hot-plug, menu events, last device. */
  update(now: number): void;
  /** Connected devices, keyboard first. The touch device appears after the first touch. */
  devices(): readonly DeviceInfo[];
  device(id: string): DeviceInfo | undefined;
  /** Menu events produced by the last update(). */
  menuEvents(): readonly MenuEvent[];
  /** Which devices play in the current match. kb1 borrows the arrow keys only while kb2 is not in the list. */
  setActive(ids: readonly string[]): void;
  /** Poll this device right now and return one tick of intent. Call once per sim tick. */
  read(deviceId: string, view: ViewInfo, ctx: ReadContext): PlayerInput;
  /** Ignore everything held at this moment until it is let go (closing a menu must not pass the ball). */
  flush(deviceId?: string): void;
  rumble(deviceId: string, strong: number, weak: number, ms: number): void;
  /** Inline SVG. Without a device: whatever was used last. */
  glyph(name: GlyphName, deviceId?: string): string;
  last(): DeviceInfo;
  setTouchVisible(b: boolean): void;
  /** Wait for the next button on that device and bind it. Conflicts swap, so no action is ever left without a button. */
  rebind(deviceId: string, action: KeyAction): Promise<RebindResult>;
  cancelRebind(): void;
  resetBindings(deviceId: string): void;
  onChange(cb: (c: InputChange) => void): () => void;
  dispose(): void;
}
