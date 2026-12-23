// UI entry: createUI(app) builds the menus and the HUD, and returns the handle the runtime drives.
import type { MatchConfig } from '../../shared/types.ts';
import type { AppApi, SlotDevice, UiHandle } from './api.ts';
import type { Ctx } from './ctx.ts';
import { profile } from '../profile.ts';
import { printTextures } from './art.ts';
import { big, button, h, sheet } from './kit.ts';
import { Shell, type Screen } from './shell.ts';
import { MatchHud } from './hud.ts';
import { Lessons } from './lessons.ts';
import { buildMatch, rosterFighter } from './match.ts';
import { warmHeads } from './heads.ts';
import { crewById, crewInfo } from './content/teams.ts';
import { credits, main, title } from './screens/home.ts';
import { loading, options, pick, sides } from './screens/play.ts';
import { lobby, online } from './screens/online.ts';
import { tour, training } from './screens/tour.ts';
import { creator, locker, people } from './screens/people.ts';
import { howto, settings } from './screens/settings.ts';
import { lost, pause, results } from './screens/match.ts';
export type * from './api.ts';
declare const DEBUG: boolean;

/** Everyone the match panel may show, drawn before the ball is in play. */
const warmPanel = (config: MatchConfig) => warmHeads(config.controllers.flatMap(k => (k.scope === 'team' ? [0, 1, 2].map(i => k.team * 3 + i) : [k.body]).map(i => ({ look: config.lineup[i].look, kit: config.teams[k.team].kit }))));
export function createUI(app: AppApi): UiHandle {
  const shell = new Shell(app), hud = new MatchHud(app.input, () => openPause(undefined)); let live: MatchConfig | null = null, isOnline = false, loader: ReturnType<typeof loading> | null = null, booted = false, turn = 0;
  const access = () => { const s = profile.settings, d = document.documentElement.classList; d.toggle('bigtext', s.bigText); d.toggle('still', s.reducedMotion); };
  const real = { settingsChanged: app.settingsChanged.bind(app) }; app.settingsChanged = (s, k) => { access(); real.settingsChanged(s, k); };
  const base = () => (c.meta?.kind === 'training' ? 'training' : 'main');
  const c: Ctx = {
    app, shell, meta: null, devices: [],
    start(plan, meta) {
      const { config, devices } = buildMatch(plan); c.meta = meta; const mine = ++turn; warmPanel(config); loader = loading(c, plan, plan.court); shell.push(loader);
      app.startMatch(config, devices).then(() => { if (mine === turn) handle.matchStarted(config, devices, false); }, () => { if (mine === turn && shell.top?.id === 'loading') shell.pop(); });
    },
    again(cfg) {
      const k = cfg ?? live; if (!k) return; const config: MatchConfig = { ...structuredClone(k), id: k.id + '+', seed: (Math.imul(k.seed, 48271) + 11) >>> 1 || 7 }, devices = c.devices.map(d => ({ ...d })), mine = ++turn; loader = loading(c, null, k.court); shell.reset(loader); if (live) { live = null; hud.setVisible(false); }
      app.startMatch(config, devices).then(() => { if (mine === turn) handle.matchStarted(config, devices, false); }, () => { if (mine === turn) c.quitTo('main'); });
    },
    quitTo(where) {
      turn++; if (live && isOnline) app.online.leave(); live = null; isOnline = false; c.devices = []; hud.setVisible(false); hud.lessons = null; app.quit(); app.input.setTouchVisible(false); const m = main(c);
      const sub: Record<string, () => Screen> = { tour: () => tour(c), training: () => training(c), solo: () => options(c), same: () => sides(c), online: () => online(c) }; c.meta = null; if (where === 'main') shell.reset(m); else shell.reset(m, sub[where]());
    },
    go: {
      main: () => shell.reset(main(c)), solo: () => shell.push(options(c)), same: () => shell.push(sides(c)), online: code => shell.push(online(c, code)), lobby: () => { if (shell.top?.id === 'results') { live = null; hud.setVisible(false); app.quit(); shell.reset(main(c), online(c), lobby(c)); } else shell.push(lobby(c)); }, tour: () => shell.push(tour(c)), training: () => shell.push(training(c)),
      people: p => shell.push(people(c, p)), creator: s => shell.push(creator(c, s)), locker: t => shell.push(locker(c, t)), settings: t => shell.push(settings(c, t)), howto: t => shell.push(howto(c, t)), credits: () => shell.push(credits(c)), options: hs => shell.push(options(c, hs)), pause: d => openPause(d), results: (s, k) => shell.reset(results(c, s, k)),
    },
  };
  void pick; void base;
  const menuUp = () => shell.stack.length > 0, resume = () => { shell.clear(); app.input.flush(); app.resume(); touch(); if (!isOnline) checkPads(); };
  const touch = () => app.input.setTouchVisible(!!live && !menuUp() && c.devices.some(d => d.deviceId === 'touch'));
  function openPause(by?: string) { if (!live || menuUp()) return; app.pause(); app.input.flush(); /* a direction held in play must not run through the menu */ shell.sfx('tear'); const s = hud.scoreText(); shell.push(pause(c, by, resume, s)); touch(); }
  function openLost(d: SlotDevice) {
    if (!live) return; if (!isOnline) app.pause(); shell.sfx('error');
    shell.push(lost(c, d.slot, d.deviceId, to => { app.setSlotDevice(d.slot, to); if (to) d.deviceId = to; else c.devices = c.devices.filter(x => x !== d); hud.setDevices(c.devices); if (hud.lessons && to) hud.lessons.setDevice(to); const i = shell.stack.findIndex(s => s.id === 'lost'); if (i >= 0) shell.stack.splice(i, 1); after(); }));
  }
  /** Back to whatever was open before the pad went: usually the match, sometimes a pause menu. */
  const after = () => { if (menuUp()) shell.redraw(); else resume(); };
  /** Several pads can vanish at once (a hub, a flat dongle): deal with them one at a time. */
  const checkPads = () => { if (!live || shell.stack.some(s => s.id === 'lost')) return; const d = c.devices.find(x => app.input.device(x.deviceId)?.kind === 'pad' && !app.input.device(x.deviceId)?.connected); if (d) openLost(d); };

  app.input.onChange(e => {
    shell.glyphs();
    if (e.t === 'disconnected') { const mine = c.devices.some(d => d.deviceId === e.device.id); if (live && mine && shell.top?.id !== 'results') checkPads(); else if (booted) shell.toast(`${e.device.name} unplugged`); }
    if (e.t === 'connected' || e.t === 'reconnected') {
      // the same pad can come back on another index: treat an identical id as the one we lost
      const top = shell.top?.id === 'lost' ? c.devices.find(d => !app.input.device(d.deviceId)?.connected && app.input.device(d.deviceId)?.kind === 'pad') ?? c.devices.find(d => d.deviceId === e.device.id) : undefined;
      if (top && (top.deviceId === e.device.id || (app.input.device(top.deviceId)?.raw === e.device.raw && !c.devices.some(d => d.deviceId === e.device.id)))) { if (top.deviceId !== e.device.id) { top.deviceId = e.device.id; app.setSlotDevice(top.slot, e.device.id); hud.setDevices(c.devices); } shell.stack = shell.stack.filter(s => s.id !== 'lost'); after(); }
      else if (shell.top?.id === 'lost') shell.refresh(); if (booted && e.device.kind === 'pad') shell.toast(`${e.device.name} ${e.t === 'connected' ? 'joined in' : 'is back'}`, '#15a89f');
    }
    if (e.t === 'last' && live && !menuUp() && c.devices.length === 1) { // one player: whatever they pick up is theirs
      const d = c.devices[0], id = e.device.id === 'kb2' ? 'kb1' : e.device.id; if (d.deviceId !== id) { d.deviceId = id; app.setSlotDevice(d.slot, id); hud.setDevices(c.devices); hud.lessons?.setDevice(id); touch(); }
    }
  });
  profile.onSync(() => { app.settingsChanged(profile.settings, []); if (menuUp()) shell.refresh(); });
  app.online.on(e => { if (e.t === 'chat' && live && isOnline) hud.chat(e.seat, e.phrase); });
  shell.onStack = () => { document.body.classList.toggle('playing', !menuUp()); touch(); };

  const handle: UiHandle = {
    hud, get blocking() { return menuUp(); },
    update(dt) {
      if (live && isOnline) hud.claim = app.online.state?.claim ?? -1; if (live && !menuUp()) { const p = app.input.menuEvents().find(e => e.pause && !e.repeat && (app.input.device(e.device)?.kind !== 'pad' || c.devices.some(d => d.deviceId === e.device))); if (p) { openPause(p.device); return; } }
      shell.update(dt);
    },
    matchStarted(config, devices, online) {
      turn++; live = config; isOnline = online; c.devices = devices.map(d => ({ ...d })); if (online) { c.meta = { kind: 'online' }; warmPanel(config); } if (config.mode !== 'training') profile.see('matches');
      hud.lessons = c.meta?.kind === 'training' && c.meta.drill !== undefined ? new Lessons(c.meta.drill, c.devices[0]?.deviceId ?? 'kb1', app.input, app) : null; hud.setDevices(c.devices); hud.setVisible(true); loader = null; shell.clear(); touch(); checkPads();
    },
    matchOver(s, config) { if (!live) return; live = null; app.input.setTouchVisible(false); hud.setVisible(false); if (isOnline) app.endMatch?.(); else app.quit(); shell.reset(results(c, structuredClone(s), config)); if (!isOnline) app.input.flush(); },
    pause() { openPause(undefined); },
    progress(v, label) { if (loader) loader.set(v, label); },
    fatal(message) { turn++; live = null; hud.setVisible(false); app.input.setTouchVisible(false); const s: Screen = { id: 'fatal', wall: 'ink', onBack: () => c.quitTo('main'), prompts: () => [], view: () => h('div.wait', null, big('Well, bugger', 'worn'), h('p', null, message), button('ok', 'Back to the menu', () => c.quitTo('main'), { cls: 'go' })) }; shell.reset(s); },
    toast: (m, col) => shell.toast(m, col),
  };
  if (DEBUG || new URLSearchParams(location.search).has('dev')) (window as any).__ui = { shell, c, hud, handle, fighters: rosterFighter, crew: (id: string) => crewInfo(crewById(id)) }; // for tools and tests
  // Name tags used to default to the whole team. Old saves hold that default as if it had been chosen, so move them over once.
  if (!profile.seen('tags')) { if (profile.settings.playerMarkers === 'team') profile.settings.playerMarkers = 'mine'; profile.see('tags'); }
  access(); app.audio.menuMusic(); void sheet;
  const code = /^[A-Z]{4}$/.exec((new URLSearchParams(location.search).get('room') ?? '').toUpperCase())?.[0];
  const begin = () => { booted = true; if (code) { history.replaceState(null, '', location.pathname); shell.reset(main(c), online(c, code)); } else shell.replace(main(c)); };
  shell.reset(title(c, begin)); void printTextures(); void document.fonts?.ready.then(() => { if (menuUp()) shell.redraw(); });
  return handle;
}
