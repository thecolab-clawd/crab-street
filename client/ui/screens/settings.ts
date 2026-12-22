import type { Screen } from '../shell.ts';
import type { Settings } from '../../../shared/types.ts';
import { ACTIONS, KEY_MOVES, type KeyAction } from '../../input/types.ts';
import { CRAB, SCRIB, torn } from '../art.ts';
import { big, button, foc, g, h, html, option, sheet, slider, statBars, toggle } from '../kit.ts';
import { tabs } from '../shell.ts';
import { head, type Ctx } from '../ctx.ts';
import { DEFAULT_SETTINGS, profile } from '../../profile.ts';
import { TRACKS } from '../../audio/tracklist.ts';
import { SKILLS } from '../../../shared/content/skills.ts';
import { POWERUPS } from '../../../shared/content/powerups.ts';
import { powerIcon } from '../art.ts';

type Tab = 'picture' | 'sound' | 'controls' | 'play' | 'access';
const TABS: { id: Tab; name: string }[] = [{ id: 'picture', name: 'Picture' }, { id: 'sound', name: 'Sound' }, { id: 'controls', name: 'Controls' }, { id: 'play', name: 'Play' }, { id: 'access', name: 'Access' }];
export const ACTION_NAMES: Record<KeyAction, string> = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', skill: 'Skill (hold a direction)', pass: 'Pass / shove', shoot: 'Shoot / tackle', lob: 'Lob / slide', super: 'Full Send / call', switch: 'Switch / call', power: 'Use power-up', sprint: 'Sprint', close: 'Close control / jockey', stepover: 'Step-over', emoteU: 'Emote 1', emoteR: 'Emote 2', emoteD: 'Emote 3', emoteL: 'Emote 4', pause: 'Pause' };

/** A pad seen from above with live prompts for whoever is asking. */
function diagram(c: Ctx, id: string) {
  const L: [KeyAction | 'move' | 'aim', string, string][] = [['close', 'Close control', 'l'], ['switch', 'Switch', 'l'], ['move', 'Move', 'l'], ['emoteU', 'Emotes', 'l'], ['sprint', 'Sprint', 'r'], ['power', 'Power-up', 'r'], ['super', 'Full Send', 'r'], ['lob', 'Lob / slide', 'r'], ['pass', 'Pass / shove', 'r'], ['shoot', 'Shoot / tackle', 'r'], ['aim', 'Skills, aim', 'r']];
  const col = (s: string) => h('div.dc.' + s, null, L.filter(x => x[2] === s).map(x => h('div', null, g(x[0] === 'emoteU' && c.app.input.device(id)?.kind === 'pad' ? 'dpad' : x[0], id), h('span', null, x[1]))));
  return h('div.diag', null, col('l'), html(`<svg viewBox="0 0 200 130"><path d="M52 20c-22 0-32 14-38 46-5 28-6 50 8 54 13 3 21-26 35-32h86c14 6 22 35 35 32 14-4 13-26 8-54-6-32-16-46-38-46-10 0-12 5-22 5H74c-10 0-12-5-22-5z" fill="#14110f"/><path d="M36 19c4-8 26-9 32-2M132 17c6-7 28-6 32 2" stroke="#14110f" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="52" cy="48" r="13" fill="#ece1ca"/><circle cx="52" cy="48" r="8" fill="#14110f"/><circle cx="122" cy="74" r="13" fill="#ece1ca"/><circle cx="122" cy="74" r="8" fill="#14110f"/><path d="M71 64h8v7h7v8h-7v7h-8v-7h-7v-8h7z" fill="#ece1ca"/><g fill="#ff4b1f"><circle cx="149" cy="33" r="5.500"/><circle cx="162" cy="46" r="5.500"/><circle cx="136" cy="46" r="5.500"/><circle cx="149" cy="59" r="5.500"/></g></svg>`, 'dpadart'), col('r'));
}
export function settings(c: Ctx, tab0?: string): Screen {
  let tab: Tab = TABS.find(t => t.id === tab0)?.id ?? 'picture', dev = '', wait = '', off: (() => void) | null = null; const s = profile.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K], draw = true) => { s[k] = v; profile.save(); c.app.settingsChanged(s, [k]); if (draw) c.shell.refresh(); };
  const sl = (k: keyof Settings, name: string, lo = 0, hi = 1, st = .05, show?: (v: number) => string) => slider('s-' + k, name, s[k] as number, lo, hi, st, v => set(k, v as never, false), show);
  const tg = (k: keyof Settings, name: string, note?: string) => toggle('s-' + k, name, !!s[k], v => set(k, v as never), note);
  const op = <K extends keyof Settings>(k: K, name: string, o: { id: Settings[K]; name: string; note?: string }[]) => option('s-' + String(k), name, o, s[k], v => set(k, v));
  const t = () => tabs(c.shell, TABS, tab, id => { tab = id; c.app.audio.preview(null); c.shell.refresh(c.shell.focusKey.startsWith('tab-') ? 'tab-' + id : ''); c.shell.first(); });
  const bind = (a: KeyAction) => { wait = a; c.shell.refresh(); void c.app.input.rebind(dev, a).then(r => { wait = ''; if (r.reason === 'reserved') c.shell.toast('That key belongs to the browser. Try another.'); else if (r.swapped) c.shell.toast(`Swapped with ${ACTION_NAMES[r.swapped].split(' /')[0]}.`, '#15a89f'); if (r.ok) c.shell.sfx('toggle'); if (c.shell.top?.id === 'settings') c.shell.refresh(); }); };
  const rows = (): Node[] => {
    switch (tab) {
      case 'picture': return [op('quality', 'Detail', [{ id: 'auto', name: 'Auto', note: 'Looks after itself.' }, { id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }, { id: 'ultra', name: 'Ultra', note: 'Brings its own heater.' }]), sl('resScale', 'Resolution', .5, 1.5), op('fpsCap', 'Frame limit', [{ id: 0, name: 'None' }, { id: 30, name: '30' }, { id: 60, name: '60' }, { id: 120, name: '120' }]), op('camera', 'Camera', [{ id: 'tele', name: 'Side on', note: 'The whole court. Best for two.' }, { id: 'street', name: 'Street', note: 'Lower and closer.' }, { id: 'chase', name: 'Chase', note: 'Behind your player. Same Screen stays side on.' }]), sl('camZoom', 'Zoom', .7, 1.4), sl('shake', 'Shake', 0, 1.5), tg('motionBlur', 'Motion blur'), tg('ballTrail', 'Ball trail')];
      case 'sound': return [sl('master', 'Everything'), sl('music', 'Music'), sl('sfx', 'On the court'), sl('crowd', 'Crowd'), sl('ui', 'Menus'), h('div.sten.sub', null, 'On the stereo'), ...TRACKS.map(tr => { const on = !s.mutedTracks.includes(tr.id); return foc(h('div.trk' + (on ? '' : '.mute'), null, h('b', null, tr.title), h('span', null, tr.blurb), h('i', null, `${tr.bpm} bpm`), h('em', null, on ? 'In' : 'Skipped')), { k: 'tr-' + tr.id, ok: () => set('mutedTracks', on ? [...s.mutedTracks, tr.id] : s.mutedTracks.filter(x => x !== tr.id)), alt: () => c.app.audio.preview(tr.id), lr: () => set('mutedTracks', on ? [...s.mutedTracks, tr.id] : s.mutedTracks.filter(x => x !== tr.id)) }); })];
      case 'play': return [op('autoSwitch', 'Auto-switch', [{ id: 'full', name: 'Full', note: 'Follows passes, and helps you defend.' }, { id: 'passes', name: 'Passes only', note: 'Goes to whoever you passed to.' }, { id: 'off', name: 'Off', note: 'You do all of it. Brave.' }]), sl('assistAim', 'Aim help'), op('playerMarkers', 'Name tags', [{ id: 'mine', name: 'Just me' }, { id: 'team', name: 'My team' }, { id: 'all', name: 'Everyone' }]), tg('radar', 'Radar', 'A small map at the bottom.'), tg('hints', 'Button hints', 'Shown for your first few matches.'), tg('mouseAim', 'Mouse aim', 'Aim with the mouse. Left shoots, right passes.'), sl('touchScale', 'Touch size', .7, 1.4), tg('touchLeft', 'Left-handed touch')];
      case 'access': return [tg('bigText', 'Bigger words'), tg('reducedMotion', 'Less movement', 'Cuts instead of slides. No screen shake.'), op('colorblind', 'Colour help', [{ id: 'off', name: 'Off' }, { id: 'deutan', name: 'Deutan', note: 'Green-weak' }, { id: 'protan', name: 'Protan', note: 'Red-weak' }, { id: 'tritan', name: 'Tritan', note: 'Blue-weak' }]), tg('rumble', 'Rumble'), op('glyphs', 'Button pictures', [{ id: 'auto', name: 'Match the pad' }, { id: 'xbox', name: 'Always Xbox' }, { id: 'playstation', name: 'Always PlayStation' }]), button('wipe', 'Reset settings', () => { Object.assign(s, structuredClone(DEFAULT_SETTINGS)); profile.save(); c.app.settingsChanged(s, Object.keys(s) as (keyof Settings)[]); c.shell.toast('Back to how it came.'); c.shell.refresh(); }, { cls: 'light' })];
      case 'controls': { const list = c.app.input.devices().filter(d => d.kind !== 'touch'); if (!list.some(d => d.id === dev)) dev = c.app.input.last().kind === 'touch' ? 'kb1' : list.find(d => d.id === c.app.input.last().id)?.id ?? 'kb1'; const pad = c.app.input.device(dev)?.kind === 'pad', acts: KeyAction[] = pad ? [...ACTIONS] : [...KEY_MOVES, ...ACTIONS];
        return [option('dev', 'For', list.map(d => ({ id: d.id, name: d.id === 'kb1' ? 'Keyboard' : d.name })), dev, v => { dev = v; c.shell.refresh(); }), h('div.binds', null, acts.map(a => foc(h('div.bind' + (wait === a ? '.wait' : ''), null, h('span', null, ACTION_NAMES[a]), wait === a ? h('b', null, pad ? 'Press a button' : 'Press a key') : g(a, dev)), { k: 'b-' + a, ok: () => bind(a) }))), button('defs', 'Put them back', () => { c.app.input.resetBindings(dev); profile.save(); c.shell.toast('Defaults restored.'); c.shell.refresh(); }, { cls: 'light' })]; }
    }
  };
  return {
    id: 'settings', wall: 'teal', seed: 111, onTab: d => { if (!wait) t().go(d); }, enter() { off = c.app.input.onChange(e => { if (e.t === 'bindings') profile.save(); if ((e.t === 'connected' || e.t === 'disconnected') && c.shell.top?.id === 'settings') c.shell.refresh(); }); }, leave() { off?.(); c.app.input.cancelRebind(); c.app.audio.preview(null); },
    onMenu(e) { if (wait && e.k === 'back') c.app.input.cancelRebind(); return !!wait; }, onBack() { if (wait) c.app.input.cancelRebind(); else c.shell.pop(); },
    prompts: () => [[tab === 'controls' ? 'ok' : 'navLR', tab === 'controls' ? 'Rebind' : 'Change'], ...(tab === 'sound' ? [['alt', 'Listen'] as any] : []), ['back', 'Back', () => c.shell.goBack()]],
    back: () => h('div.pb', null, h('div.dots', { style: 'inset:auto 0 0 0;height:75%' })),
    view: () => h('div.settings', null, sheet('setp', 'trb', null, h('div.chead', null, big('Settings', 'worn')), t().el, h('div.rows', { 'data-scroll': 'set-' + tab }, rows())), tab === 'controls' ? sheet('dg.s-white', 'trbl', null, diagram(c, dev)) : h('div.setart', { html: CRAB() })),
  };
}

type HT = 'basics' | 'skills' | 'power';
const HTABS: { id: HT; name: string }[] = [{ id: 'basics', name: 'The basics' }, { id: 'skills', name: 'Skills' }, { id: 'power', name: 'Power-ups' }];
const FL: Record<string, string> = { f: 'M16 26V7m-7 7l7-8 7 8', b: 'M16 6v19m-7-7l7 8 7-8', l: 'M26 16H7m7-7l-8 7 8 7', r: 'M6 16h19m-7-7l8 7-8 7' };
export function howto(c: Ctx, tab0?: string): Screen {
  let tab: HT = HTABS.find(t => t.id === tab0)?.id ?? 'basics'; const t = () => tabs(c.shell, HTABS, tab, id => { tab = id; c.shell.refresh('tab-' + id); });
  const skill = () => { const seen = new Set<string>(); return SKILLS.filter(s => !seen.has(s.name) && seen.add(s.name)).map((s, i) => foc(h('div.sk', null, h('div.how', null, s.mod === 'sprint' ? g('sprint') : s.mod === 'close' ? g('close') : null, s.flick === 'none' ? g('stepover') : s.flick === 'auto' ? [g('shoot'), g('pass')] : [g('aim'), html(`<svg viewBox="0 0 32 32"><path d="${s.mirror ? 'M27 16H5m7-7l-8 7 8 7M20 9l8 7-8 7' : FL[s.flick]}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`, 'fl')]), h('b', null, s.name), h('span', null, s.blurb), h('i.sten', null, '+' + s.heat)), { k: 'sk' + i })); };
  const basics = () => { const cols: [string, [any, string][]][] = [['On the ball', [['pass', 'Pass. Hold for longer.'], ['shoot', 'Shoot. Hold for harder.'], ['lob', 'Lob it over them.'], ['aim', 'Flick for a skill.'], ['close', 'Close control.'], ['sprint', 'Sprint. Costs puff.']]], ['Off the ball', [['shoot', 'Tackle. Time it.'], ['lob', 'Slide. Commit.'], ['pass', 'Shove. Politely.'], ['close', 'Jockey. Stay goal side.'], ['switch', 'Switch player, or call for it.'], ['power', 'Use your power-up.']]]];
    return [h('div.bas', null, cols.map(([n, r]) => h('div', null, big(n), r.map(([k, x]) => h('div.br', null, g(k), h('span', null, x)))))), h('div.send', null, g('super'), h('p', null, h('b', null, 'Full Send. '), 'Tricks, nutmegs, tackles and wall passes fill the meter. When it is full, anyone on your side with the ball can send it. They can tackle you while you wind up, so find some room.')), h('p.walls', null, 'No throw-ins, no corners. The walls are in play. Dave is in goal at both ends, so nothing is really anyone else\'s fault.')]; };
  return {
    id: 'howto', wall: 'orange', focus0: 'tab-basics', seed: 121, onTab: d => t().go(d), prompts: () => [['tabR', 'Next page', () => t().go(1)], ['back', 'Back', () => c.shell.goBack()]], back: () => h('div.pb', null, h('div.dots', { style: 'inset:auto 0 0 0;height:75%' })),
    view: () => h('div.howto', null, sheet('hp', 'trbl', null, h('div.chead', null, big('How to play', 'worn')), t().el, h('div.hbody.h-' + tab, { 'data-scroll': 'how-' + tab }, tab === 'basics' ? basics() : tab === 'skills' ? skill() : POWERUPS.map((p, i) => foc(h('div.pw', null, html(powerIcon(i)), h('div', null, h('b', null, p.name), h('span', null, p.blurb))), { k: 'pw' + i }))))),
  };
}
export { SCRIB, torn, statBars };
