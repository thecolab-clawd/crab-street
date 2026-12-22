// Input: devices in, one tick of intent out. See types.ts for the interface.
//
// What the buttons mean on the wire (shared/types.ts BTN), decided at the moment of the press and kept until release,
// so losing the ball while charging a shot never turns the held button into a tackle:
//   pass     PASS, or a shove (TACKLE+CLOSE) while they have the ball
//   shoot    SHOOT, or a standing tackle (TACKLE alone) while they have the ball
//   lob      LOB, or a slide (TACKLE+SPRINT) while they have the ball
//            With the ball loose or at a team-mate's feet all three stay kicks, which the sim buffers into first-time strikes
//            The sim picks the tackle from SPRINT/CLOSE, so both are forced to match the button for as long as it is held
//   super    SUPER when the meter is full and we are on the ball, otherwise CALL for a locked player
//   switch   SWITCH for a whole team, CALL for a locked player
//   flick    SKILL for a few samples with ax/az one of 8 directions; in team defence SWITCH in that direction
//   stepover SKILL with ax = az = 0
//   emote    EMOTE with ax/az = the d-pad direction in screen axes (up = 0,-1)
import { BTN, type PlayerInput, type Settings } from '../../shared/types.ts';
import { ACTIONS, type Action, type DeviceInfo, type GlyphName, type InputChange, type InputManager, type KeyAction, type MenuEvent, type MenuKey, type ReadContext, type RebindResult, type ViewInfo } from './types.ts';
import { KB1_DEFAULT, KB2_DEFAULT, KEY_ACTIONS, RESERVED, bindKey, bindPad, keyMap, padMap, type KeyMap, type PadMap } from './bindings.ts';
import { identify, readPad, stick, type PadState } from './pads.ts';
import { drawGlyph } from './glyphs.ts';
import { TouchPad } from './touch.ts';
export * from './types.ts';
export { keyLabel } from './glyphs.ts';

const FLICK_ON = .72, FLICK_OFF = .38, FLICK_HOLD = 3; // samples: long enough for one press edge, short enough to never be a hold
const REPEAT_DELAY = 360, REPEAT_RATE = 95;
const q = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 127) / 127 || 0;
const EMOTE: Partial<Record<Action, [number, number]>> = { emoteU: [0, -1], emoteR: [1, 0], emoteD: [0, 1], emoteL: [-1, 0] };

/** Everything remembered about one device. Never shared, so two devices cannot affect each other. */
class Dev {
  info: DeviceInfo; pad: PadState = { b: [], lx: 0, ly: 0, rx: 0, ry: 0 }; seen = new Set<number>();
  latch = new Map<string, number>();           // action -> buttons it produced when pressed
  ignore = new Set<string>();                  // held through a flush
  armed = true; flickT = 0; fx = 0; fz = 0; flickBtn = 0;
  menuHeld = new Map<MenuKey, number>();       // key -> time of next repeat
  capture: { a: KeyAction; done: (r: RebindResult) => void; base: Set<number> } | null = null;
  constructor(info: DeviceInfo) { this.info = info; }
}

export function createInput(getSettings: () => Settings): InputManager {
  const devs = new Map<string, Dev>(), subs = new Set<(c: InputChange) => void>(), menu: MenuEvent[] = [], queue: MenuEvent[] = [];
  const emit = (c: InputChange) => { for (const f of subs) f(c); };
  const add = (info: DeviceInfo) => { const d = new Dev(info); devs.set(info.id, d); return d; };
  const kb1 = add({ id: 'kb1', kind: 'keyboard', family: 'keyboard', name: 'Keyboard', connected: true, raw: 'kb1' });
  const kb2 = add({ id: 'kb2', kind: 'keyboard', family: 'keyboard', name: 'Keyboard, right side', connected: true, raw: 'kb2' });
  let active = new Set<string>(['kb1']), lastId = 'kb1', now = 0;
  const maps = new Map<string, { src: unknown; pad: PadMap | null; key: KeyMap | null }>(); // parsed once per saved object

  function mapOf(d: Dev) {
    const src = getSettings().bindings[d.info.id]; let m = maps.get(d.info.id);
    if (!m || m.src !== src) { m = { src, pad: d.info.kind === 'pad' ? padMap(src) : null, key: d.info.kind === 'keyboard' ? keyMap(src, d === kb2 ? KB2_DEFAULT : KB1_DEFAULT) : null }; maps.set(d.info.id, m); }
    return m;
  }
  function used(d: Dev) { if (lastId !== d.info.id) { lastId = d.info.id; emit({ t: 'last', device: d.info }); } }

  /* ---------------- pads */
  const rawPads = (): (Gamepad | null)[] => { try { return [...(navigator.getGamepads?.() ?? [])]; } catch { return []; } };
  function hotplug(list: (Gamepad | null)[]) {
    for (const g of list) {
      if (!g || !g.connected) continue; const id = 'pad' + g.index, d = devs.get(id);
      if (d && d.info.raw === g.id) { if (!d.info.connected) { d.info.connected = true; heldNow(d, g); emit({ t: 'reconnected', device: d.info }); } continue; }
      const who = identify(g.id), same = [...devs.values()].filter(x => x.info.kind === 'pad' && x.info.id !== id && x.info.name.startsWith(who.name)).length;
      const nd = add({ id, kind: 'pad', family: who.family, name: who.name + (same ? ' ' + (same + 1) : ''), connected: true, raw: g.id });
      maps.delete(id); heldNow(nd, g); emit({ t: 'connected', device: nd.info });
    }
    for (const d of devs.values()) if (d.info.kind === 'pad' && d.info.connected && !list.some(g => g?.connected && 'pad' + g.index === d.info.id)) {
      d.info.connected = false; d.latch.clear(); d.menuHeld.clear(); d.flickT = 0; d.pad.b.fill(0); d.pad.lx = d.pad.ly = d.pad.rx = d.pad.ry = 0;
      if (d.capture) finish(d, { ok: false, reason: 'gone' }); emit({ t: 'disconnected', device: d.info });
    }
  }
  // The button press that wakes a pad up should still count in menus ("press to join"), so only match actions are swallowed.
  function heldNow(d: Dev, g: Gamepad) { readPad(g, d.info.family, d.pad, d.seen); const m = padMap(getSettings().bindings[d.info.id]); for (const a of ACTIONS) if ((d.pad.b[m[a]] ?? 0) > .4) d.ignore.add(a); }
  function poll(d: Dev) { const g = rawPads().find(x => x && 'pad' + x.index === d.info.id && x.connected); if (g) readPad(g, d.info.family, d.pad, d.seen); }

  /* ---------------- keyboard: events set state, read() samples it */
  const down = new Set<string>(), tapped = new Set<string>(); let mouseX = 0, mouseY = 0, mouseSeen = false; const mouseBtn = new Set<string>();
  const typing = () => { const e = document.activeElement; return e instanceof HTMLInputElement && e.type === 'text'; };
  const MENU1: Record<string, MenuKey> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'ok', Escape: 'back', KeyF: 'alt', KeyR: 'alt2', KeyQ: 'tabL', KeyE: 'tabR', KeyJ: 'ok', KeyK: 'back', KeyP: 'start' };
  const MENU2: Record<string, MenuKey> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', Backspace: 'back', PageUp: 'tabL', PageDown: 'tabR', Slash: 'alt', Quote: 'alt2', Backslash: 'start', Numpad8: 'up', Numpad2: 'down', Numpad4: 'left', Numpad6: 'right' };
  function onKey(e: KeyboardEvent) {
    const c = e.code; if (e.metaKey || (e.ctrlKey && !c.startsWith('Control')) || (e.altKey && c === 'Tab')) return;
    const cap = kb1.capture ? kb1 : kb2.capture ? kb2 : null;
    if (cap) {
      e.preventDefault(); if (e.repeat) return;
      if (c === 'Escape' && cap.capture!.a !== 'pause') return finish(cap, { ok: false, reason: 'cancelled' });
      if (RESERVED.has(c) || !c) return finish(cap, { ok: false, reason: 'reserved' });
      const m = structuredClone(mapOf(cap).key!), a = cap.capture!.a, swapped = bindKey(m, a, c); save(cap, m); return finish(cap, { ok: true, swapped });
    }
    if (typing() && c !== 'Enter' && c !== 'NumpadEnter' && c !== 'Escape') return;
    if (/^(Arrow|Page|Space$|Tab$|Backspace$|Enter$|Slash$|Quote$)/.test(c) || e.key === '/' || e.key === "'" || inMap(kb1, c) || inMap(kb2, c)) e.preventDefault(); // no scrolling, no quick-find on any layout, no native click on top of ours, no browser shortcut on a key somebody plays with
    if (e.repeat || down.has(c)) return;
    down.add(c); tapped.add(c);
    const one = MENU1[c], two = MENU2[c], d = two && !one ? kb2 : kb1; let k: MenuKey = one ?? two ?? 'any'; const map = mapOf(d).key!, user = KEY_ACTIONS.find(a => map[a].includes(c));
    if (k === 'any' && user === 'pause') k = 'start'; else if (k === 'start' && user && user !== 'pause') k = 'any'; // a rebound pause key works; a key bound to playing never pauses
    const pause = pauses(c), by = pause && !one && mapOf(kb2).key!.pause.includes(c) ? kb2 : d; push(by, by !== d && k === 'any' ? 'start' : k, pause); used(active.has('kb2') && inMap(kb2, c) ? kb2 : kb1);
  }
  const inMap = (d: Dev, c: string) => { const m = mapOf(d).key!; return KEY_ACTIONS.some(a => m[a].includes(c)); };
  /** Escape and the pause key of either layout, unless somebody in this match plays with that key. */
  const pauses = (c: string) => ![kb1, kb2].some(d => active.has(d.info.id) && KEY_ACTIONS.some(a => a !== 'pause' && mapOf(d).key![a].includes(c))) && (c === 'Escape' || [kb1, kb2].some(d => mapOf(d).key!.pause.includes(c)));
  function push(d: Dev, k: MenuKey, pause: boolean) { queue.push({ device: d.info.id, k, repeat: false, pause }); if (k === 'up' || k === 'down' || k === 'left' || k === 'right') d.menuHeld.set(k, now + REPEAT_DELAY); }
  function onKeyUp(e: KeyboardEvent) { if (e.code.startsWith('Meta')) down.clear(); /* macOS never reports the release of a key let go while Cmd is down */ down.delete(e.code); const k1 = MENU1[e.code], k2 = MENU2[e.code]; if (k1) kb1.menuHeld.delete(k1); if (k2) kb2.menuHeld.delete(k2); }
  function onBlur() { down.clear(); tapped.clear(); mouseBtn.clear(); for (const d of devs.values()) d.menuHeld.clear(); touch.release(); }
  const mouseAim = () => !!getSettings().mouseAim;
  function onMouse(e: PointerEvent) { if (e.pointerType !== 'mouse') return; mouseX = e.clientX; mouseY = e.clientY; mouseSeen = true; }
  function onMouseBtn(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !mouseAim()) return; const a = e.button === 0 ? 'shoot' : e.button === 2 ? 'pass' : e.button === 1 ? 'lob' : '';
    if (!a) return; if (e.type === 'pointerdown') { mouseBtn.add(a); tapped.add('mouse:' + a); } else mouseBtn.delete(a);
  }

  /* ---------------- touch */
  const touch = new TouchPad(); let touchWanted = false;
  touch.onStart = () => queue.push({ device: 'touch', k: 'start', repeat: false, pause: true });
  touch.onUse = () => used(touchDev());
  const touchDev = () => devs.get('touch') ?? (() => { const d = add({ id: 'touch', kind: 'touch', family: 'touch', name: 'Touch', connected: true, raw: 'touch' }); emit({ t: 'connected', device: d.info }); return d; })();
  function onAnyTouch(e: PointerEvent) { if (e.pointerType === 'touch') used(touchDev()); else if (e.pointerType === 'mouse' && e.type === 'pointerdown' && lastId === 'touch') used(kb1); }

  /* ---------------- is an action held on this device right now? */
  function held(d: Dev, a: Action | 'skill'): boolean {
    if (d.info.kind === 'pad') { if (a === 'skill') return false; const i = mapOf(d).pad![a], v = d.pad.b[i] ?? 0; return v > (d.latch.has(a) ? .22 : .38); }
    if (d.info.kind === 'touch') return a === 'sprint' ? touch.sprint : touch.held.has(a) || touch.tapped.has(a);
    return mapOf(d).key![a].some(c => down.has(c) || tapped.has(c)) || (d === kb1 && (mouseBtn.has(a) || tapped.has('mouse:' + a)));
  }
  const def = (c: ReadContext) => !c.hasBall && (c.defending ?? true);
  function meaning(a: Action, c: ReadContext): number {
    switch (a) {
      case 'pass': return def(c) ? BTN.TACKLE | BTN.CLOSE : BTN.PASS; case 'lob': return def(c) ? BTN.TACKLE | BTN.SPRINT : BTN.LOB;
      case 'shoot': return def(c) ? BTN.TACKLE : BTN.SHOOT;
      case 'super': return c.superReady && (c.hasBall || c.scope === 'team') ? BTN.SUPER : c.scope === 'player' ? BTN.CALL : 0;
      case 'switch': return c.scope === 'team' ? BTN.SWITCH : BTN.CALL;
      case 'power': return BTN.POWERUP; case 'sprint': return BTN.SPRINT; case 'close': return BTN.CLOSE;
      case 'stepover': return BTN.SKILL; case 'pause': return 0; default: return BTN.EMOTE;
    }
  }
  const s1 = { x: 0, y: 0, m: 0 }, s2 = { x: 0, y: 0, m: 0 };
  function flick(d: Dev, x: number, y: number, yaw: number, c: ReadContext) { // screen direction, y down
    const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4), sx = Math.cos(a), sy = Math.sin(a);
    d.fx = q(-Math.sin(yaw) * sx - Math.cos(yaw) * sy); d.fz = q(Math.cos(yaw) * sx - Math.sin(yaw) * sy);
    d.flickBtn = !c.hasBall && c.scope === 'team' ? BTN.SWITCH : BTN.SKILL; d.flickT = FLICK_HOLD;
  }
  function read(id: string, view: ViewInfo, c: ReadContext): PlayerInput {
    const out: PlayerInput = { mx: 0, mz: 0, ax: 0, az: 0, buttons: 0 }, d = devs.get(id); if (!d || !d.info.connected) return out;
    let mx = 0, my = 0, rx = 0, ry = 0; const yaw = view.yaw;
    if (d.info.kind === 'pad') {
      poll(d); stick(d.pad.lx, d.pad.ly, s1); stick(d.pad.rx, d.pad.ry, s2, .2, .95, 1); mx = s1.x; my = s1.y; rx = s2.x; ry = s2.y;
      if (s2.m > FLICK_ON && d.armed) { d.armed = false; flick(d, rx, ry, yaw, c); } else if (s2.m < FLICK_OFF) d.armed = true;
    } else if (d.info.kind === 'touch') {
      stick(touch.mx, touch.my, s1, .12, .9, 1.15); mx = s1.x; my = s1.y; touch.context(c);
      if (touch.flick) { flick(d, touch.flick.x, touch.flick.y, yaw, c); touch.flick = null; }
    } else {
      const k = mapOf(d).key!, on = (a: 'up' | 'down' | 'left' | 'right', arrow: string) => +(k[a].some(x => down.has(x) || tapped.has(x)) || (d === kb1 && !active.has('kb2') && (down.has(arrow) || tapped.has(arrow))));
      mx = on('right', 'ArrowRight') - on('left', 'ArrowLeft'); my = on('down', 'ArrowDown') - on('up', 'ArrowUp');
      const m = Math.hypot(mx, my) || 1; mx /= m; my /= m;
      if (held(d, 'skill')) { if (!d.latch.has('skill')) { d.latch.set('skill', 1); if (mx || my) flick(d, mx, my, yaw, c); else { d.fx = d.fz = 0; d.flickBtn = BTN.SKILL; d.flickT = FLICK_HOLD; } } } else d.latch.delete('skill');
      if (d === kb1 && mouseAim() && mouseSeen) { const ddx = mouseX - (view.sx ?? innerWidth / 2), ddy = mouseY - (view.sy ?? innerHeight / 2), l = Math.hypot(ddx, ddy); if (l > 12) { rx = ddx / l; ry = ddy / l; } }
    }
    // screen to world: right = (-sin, cos), up the screen = (cos, sin)
    out.mx = q(-Math.sin(yaw) * mx - Math.cos(yaw) * my); out.mz = q(Math.cos(yaw) * mx - Math.sin(yaw) * my);
    out.ax = q(-Math.sin(yaw) * rx - Math.cos(yaw) * ry); out.az = q(Math.cos(yaw) * rx - Math.sin(yaw) * ry);
    let em: [number, number] | undefined, step = false, tackle = 0;
    for (const a of ACTIONS) {
      if (!held(d, a)) { d.latch.delete(a); d.ignore.delete(a); continue; }
      if (d.ignore.has(a)) continue;
      let bits = d.latch.get(a); if (bits === undefined) d.latch.set(a, bits = meaning(a, c));
      out.buttons |= bits; if (bits & BTN.TACKLE) tackle = bits; if (a === 'stepover') step = true; if (EMOTE[a]) em = EMOTE[a];
    }
    if (tackle) out.buttons = out.buttons & ~(BTN.SPRINT | BTN.CLOSE) | tackle;
    if (d.flickT > 0) { d.flickT--; out.buttons |= d.flickBtn; out.ax = d.fx; out.az = d.fz; } else if (step) out.ax = out.az = 0; else if (em) { out.ax = em[0]; out.az = em[1]; }
    if (d.info.kind === 'keyboard') { const k = mapOf(d).key!; for (const a of KEY_ACTIONS) for (const x of k[a]) tapped.delete(x); if (d === kb1) for (const x of [...tapped]) if (x.startsWith('mouse:') || x.startsWith('Arrow')) tapped.delete(x); }
    else if (d.info.kind === 'touch') touch.tapped.clear();
    return out;
  }

  /* ---------------- menus */
  const NAV: [MenuKey, number][] = [['up', 12], ['down', 13], ['left', 14], ['right', 15]];
  const PRESS: [MenuKey, number][] = [['ok', 0], ['back', 1], ['alt', 2], ['alt2', 3], ['tabL', 4], ['tabR', 5], ['any', 6], ['any', 7], ['any', 8], ['start', 9], ['any', 10], ['any', 11]];
  const was = new Map<string, Set<number>>();
  function menuPad(d: Dev) {
    const p = d.pad, w = was.get(d.info.id) ?? new Set<number>(); was.set(d.info.id, w);
    if (d.capture) { // wait for a fresh button; everything held when the capture started must come up first
      for (let i = 0; i < 18; i++) { const on = p.b[i] > .55; if (!on) d.capture.base.delete(i); else if (!d.capture.base.has(i)) { const m = { ...mapOf(d).pad! }, a = d.capture.a as Action, s = bindPad(m, a, i); save(d, m); for (let j = 0; j < 18; j++) if (p.b[j] > .3) w.add(j); return finish(d, { ok: true, swapped: s }); } }
      return;
    }
    const pm = mapOf(d).pad!, pz = pm.pause, pauses = (i: number) => i === pz || (i === 9 && !ACTIONS.some(a => pm[a] === 9)); // Start still pauses when nothing else took it
    for (const [k0, i] of PRESS) { const k = i === pz && i >= 8 ? 'start' : i === 9 && pz >= 8 && pz !== 9 ? 'any' : k0, on = p.b[i] > (w.has(i) ? .3 : .55); if (on && !w.has(i)) { w.add(i); menu.push({ device: d.info.id, k, repeat: false, pause: pauses(i) }); used(d); } else if (!on) w.delete(i); }
    if (pz > 11) { const on = p.b[pz] > (w.has(pz) ? .3 : .55); if (on && !w.has(pz)) { w.add(pz); menu.push({ device: d.info.id, k: pz > 15 ? 'start' : 'any', repeat: false, pause: true }); used(d); } else if (!on) w.delete(pz); } // the d-pad and the guide button are not in PRESS
    const sx = Math.abs(p.lx) > Math.abs(p.ly) * 1.25, sy = Math.abs(p.ly) > Math.abs(p.lx) * 1.25;
    for (const [k, i] of NAV) {
      const t = d.menuHeld.has(k) ? .35 : .6, on = p.b[i] > .5 || (k === 'up' ? sy && p.ly < -t : k === 'down' ? sy && p.ly > t : k === 'left' ? sx && p.lx < -t : sx && p.lx > t);
      if (!on) d.menuHeld.delete(k); else if (!d.menuHeld.has(k)) { d.menuHeld.set(k, now + REPEAT_DELAY); menu.push({ device: d.info.id, k, repeat: false }); used(d); }
    }
    if (Math.hypot(p.lx, p.ly) > .6 || Math.hypot(p.rx, p.ry) > .6) used(d);
  }
  function finish(d: Dev, r: RebindResult) { const c = d.capture; d.capture = null; d.menuHeld.clear(); c?.done(r); }
  function save(d: Dev, m: PadMap | KeyMap) { getSettings().bindings[d.info.id] = m; emit({ t: 'bindings', device: d.info }); }

  const on: [EventTarget, string, any, any?][] = [
    [window, 'keydown', onKey], [window, 'keyup', onKeyUp], [window, 'blur', onBlur], [window, 'pointermove', onMouse], [window, 'pointerdown', onMouse], [window, 'pointerdown', onMouseBtn], [window, 'pointerup', onMouseBtn],
    [window, 'pointerdown', onAnyTouch, true], [document, 'visibilitychange', () => { if (document.hidden) onBlur(); }],
  ];
  for (const [t, n, f, o] of on) t.addEventListener(n, f, o);
  document.body.append(touch.root);

  const api: InputManager = {
    update(t) {
      now = t; menu.length = 0; const list = rawPads(); hotplug(list);
      for (const g of list) { if (!g?.connected) continue; const d = devs.get('pad' + g.index); if (d) { readPad(g, d.info.family, d.pad, d.seen); menuPad(d); } }
      menu.push(...queue); queue.length = 0;
      for (const d of devs.values()) for (const [k, at] of d.menuHeld) if (now >= at) { d.menuHeld.set(k, now + REPEAT_RATE); menu.push({ device: d.info.id, k, repeat: true }); }
      const s = getSettings(); touch.show(touchWanted, s.touchScale, s.touchLeft);
    },
    devices: () => [...devs.values()].filter(d => d.info.connected).map(d => d.info),
    device: id => devs.get(id)?.info,
    menuEvents: () => menu,
    setActive(ids) { active = new Set(ids); },
    read,
    flush(id) {
      for (const d of devs.values()) if (!id || d.info.id === id) { if (d.info.kind === 'pad' && d.info.connected) poll(d); if (d.info.kind === 'keyboard') d.menuHeld.clear(); d.flickT = 0; d.armed = false; d.latch.clear(); for (const a of ACTIONS) if (held(d, a)) d.ignore.add(a); }
      tapped.clear(); touch.tapped.clear(); touch.flick = null;
    },
    rumble(id, strong, weak, ms) {
      if (!getSettings().rumble) return; const d = devs.get(id); if (d?.info.kind === 'touch') { if (strong > .4) navigator.vibrate?.(Math.min(40, ms)); return; }
      if (d?.info.kind !== 'pad' || !d.info.connected) return;
      const g: any = rawPads().find(x => x && 'pad' + x.index === id); if (!g) return;
      try {
        const v = g.vibrationActuator, p = v?.playEffect ? v.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }) : g.hapticActuators?.[0]?.pulse?.(Math.max(strong, weak), ms);
        p?.catch?.(() => {});
      } catch { /* some pads advertise rumble and then refuse */ }
    },
    glyph(name: GlyphName, id) {
      const g = getSettings().glyphs, d = devs.get(id ?? lastId) ?? kb1, m = mapOf(d);
      const fam = d.info.kind === 'pad' && (g === 'xbox' || g === 'playstation') ? g : d.info.family;
      return drawGlyph(name, fam, id ? (d === kb2 ? 'kb2' : 'kb1') : 'any', m.pad, m.key);
    },
    last: () => (devs.get(lastId) ?? kb1).info,
    setTouchVisible(b) { touchWanted = b; const s = getSettings(); touch.show(b, s.touchScale, s.touchLeft); },
    rebind(id, a) {
      const d = devs.get(id); if (!d || !d.info.connected || d.info.kind === 'touch' || (d.info.kind === 'pad' && !(ACTIONS as readonly string[]).includes(a))) return Promise.resolve({ ok: false, reason: 'gone' });
      api.cancelRebind();
      return new Promise(done => { const base = new Set<number>(); d.pad.b.forEach((v, i) => { if (v > .3) base.add(i); }); d.capture = { a, done, base }; });
    },
    cancelRebind() { for (const d of devs.values()) if (d.capture) finish(d, { ok: false, reason: 'cancelled' }); },
    resetBindings(id) { delete getSettings().bindings[id]; const d = devs.get(id); if (d) emit({ t: 'bindings', device: d.info }); },
    onChange(cb) { subs.add(cb); return () => { subs.delete(cb); }; },
    dispose() { for (const [t, n, f, o] of on) t.removeEventListener(n, f, o); touch.root.remove(); subs.clear(); },
  };
  hotplug(rawPads()); if (globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches) { touchDev(); lastId = 'touch'; } // phones start with touch prompts, not a keyboard's
  return api;
}
