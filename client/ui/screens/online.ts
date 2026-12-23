import type { Screen } from '../shell.ts';
import type { LobbyState, OnlineOptions, OnlinePlayer } from '../api.ts';
import { big, button, fig, foc, g, h, option, scrawl, sheet, tape, toggle } from '../kit.ts';
import { head, type Ctx } from '../ctx.ts';
import { fighterOf } from '../match.ts';
import { profile } from '../../profile.ts';
import { makeName } from '../content/names.ts';
import { DIFFS, MODES, modeById } from '../content/modes.ts';
import { crewById } from '../content/teams.ts';
import { QUICK_CHAT } from '../content/chat.ts';
import { ROSTER } from '../../../shared/content/roster.ts';
import { COURTS } from '../../../shared/content/courts.ts';
import { BALLS } from '../../../shared/content/balls.ts';

import { CODE_ALPHABET as CODE_LETTERS } from '../../../shared/net/protocol.ts';
const me = (): OnlinePlayer => { const f = fighterOf(profile.data.active); return { name: makeName(...profile.data.name), characterId: f.id, look: f.look, superId: f.superId, celebration: f.celebration, autoSwitch: profile.settings.autoSwitch }; };
const defaults = (): OnlineOptions => { const q = profile.data.quick, m = modeById(q.mode); return { mode: m.id, target: m.target, seconds: m.seconds, court: q.court, time: q.time, ball: profile.data.ball, difficulty: q.difficulty, powerups: q.powerups, open: false, format }; };
let format: 'crew' | 'duel' = 'crew'; // remembered until the page closes
const WHY = { 'not-found': 'No room with that code. Check the letters.', full: 'Six in there already.', 'full-duel': 'Two in there already, and a duel is for two.', locked: 'The door is locked. Ask whoever started it to let you in.', busy: 'The server cannot open another room right now. Try again in a minute.', offline: 'Cannot reach the server. Is the internet on?', lost: 'Lost the connection.', version: 'Your copy is out of date. Reload the page.', kicked: 'You were asked to leave.' } as const;

export function online(c: Ctx, code?: string): Screen {
  let first = code; const reel = (i: 0 | 1, d: number) => { profile.data.name[i] = (profile.data.name[i] + d + 1000) % 1000; profile.save(); c.shell.refresh(); };
  const enter = (f: () => void) => { f(); c.go.lobby(); };
  return {
    id: 'online', wall: 'teal', focus0: 'quick', seed: 33,
    enter() { if (first) { const x = first; first = undefined; enter(() => c.app.online.joinRoom(x, me())); } },
    back: () => h('div.tb', null, h('div.dots', { style: 'left:0;right:0;bottom:0;height:85%' }), big(format === 'duel' ? 'You v them' : 'Six of you', 'onw worn mis')),
    prompts: () => [['ok', 'Choose'], ['back', 'Back', () => c.shell.goBack()]],
    view() {
      const f = fighterOf(profile.data.active), [a, b] = profile.data.name, on = c.app.online;
      return h('div.online', null,
        sheet('onp', 'trb', null, head('Online', 'Bots fill the gaps. They do not mind.'), h('div.fmt', null, option('fmt', 'Game', [{ id: 'crew' as const, name: 'Crew, three a side', note: 'Up to six people, one player each.' }, { id: 'duel' as const, name: 'Duel, one each', note: 'Two people. You run a whole team.' }], format, v => { format = v; c.shell.refresh(); })), h('div.stackb', null,
          on.canResume && on.resume ? button('resume', 'Rejoin your match', () => enter(() => on.resume!()), { cls: 'go' }) : null,
          button('quick', 'Quick match', () => enter(() => on.quickMatch(me(), format)), { cls: 'go', note: 'Whoever is about' }), button('create', 'Start a room', () => enter(() => on.createRoom(me(), defaults())), { note: 'Get a code, send it round' }), button('join', 'Join with a code', () => c.shell.push(codeEntry(c)), { note: 'Four letters' }))),
        fig({ key: 'me', look: f.look, kit: crewById(profile.data.quick.home).kit, pose: 'wave', yaw: -.2 }, '', 'position:absolute;right:16rem;bottom:0;width:30rem;height:49rem'),
        sheet('idc.s-white', 'trbl', null, tape('right:3rem;top:-1.5rem;transform:rotate(4deg)'), h('div.sten', null, 'Playing as'), h('div.reels', null, foc(h('div.reel', null, h('i.ar.l'), h('b', null, makeName(a, b).split(' ')[0]), h('i.ar.r')), { k: 'nameA', ok: () => reel(0, 1), lr: d => reel(0, d) }), foc(h('div.reel', null, h('i.ar.l'), h('b', null, makeName(0, b).replace(/^\S+ /, '')), h('i.ar.r')), { k: 'nameB', ok: () => reel(1, 1), lr: d => reel(1, d) })), button('char', f.name, () => c.go.people(x => { profile.data.active = x; profile.save(); c.shell.pop(); }), { cls: 'light', note: 'Change' })),
        );
    },
  };
}
export function codeEntry(c: Ctx): Screen {
  let code = ''; const go = () => { if (code.length !== 4) return c.shell.sfx('error'); c.app.online.joinRoom(code, me()); c.shell.pop(); c.go.lobby(); };
  const add = (l: string) => { if (code.length < 4) code += l; c.shell.refresh(code.length === 4 ? 'go' : c.shell.focusKey); }, del = () => { code = code.slice(0, -1); c.shell.refresh(); };
  // Typed letters would otherwise be read as menu keys, so this screen takes them before the input module does.
  const key = (e: KeyboardEvent) => { const l = e.key.toUpperCase(); if (e.ctrlKey || e.metaKey) return; if (l.length === 1 && CODE_LETTERS.includes(l)) { e.stopImmediatePropagation(); c.shell.sfx('move'); add(l); } else if (l === 'BACKSPACE' && code) { e.stopImmediatePropagation(); del(); } else if (/^[A-Z ]$/.test(l)) e.stopImmediatePropagation(); };
  const paste = (e: ClipboardEvent) => { const t = (e.clipboardData?.getData('text') ?? '').toUpperCase(), m = /ROOM=([A-Z]{4})/.exec(t)?.[1] ?? t.trim(); code = [...m].filter(l => CODE_LETTERS.includes(l)).slice(0, 4).join(''); c.shell.refresh(code.length === 4 ? 'go' : undefined); };
  return {
    id: 'code', wall: 'orange', focus0: 'l0', seed: 8, enter() { addEventListener('keydown', key, true); addEventListener('paste', paste); }, leave() { removeEventListener('keydown', key, true); removeEventListener('paste', paste); },
    onMenu(e) { if (e.k === 'alt') { del(); return true; } if (e.k === 'start') { go(); return true; } return false; },
    prompts: () => [['ok', 'Add'], ['alt', 'Rub out', del], ['back', 'Back', () => c.shell.goBack()]],
    back: () => h('div.tb', null, h('div.dots', { style: 'left:0;right:0;bottom:0;height:70%' })),
    view: () => h('div.codes', null, sheet('', 'trbl', null, h('div.cd', null, [0, 1, 2, 3].map(i => h('b' + (i === code.length ? '.now' : ''), null, code[i] ?? '')))), h('div.letters', null, [...CODE_LETTERS].map((l, i) => foc(h('div.key', null, l), { k: 'l' + i, ok: () => add(l) }))), h('div.crow', null, button('go', 'Join', go, { cls: 'go', off: code.length !== 4 }), button('del', 'Rub out', del, { off: !code, cls: 'light' })), scrawl('ask whoever started it', 'position:absolute;right:4rem;top:2rem')),
  };
}

export function lobby(c: Ctx): Screen {
  let off: (() => void) | null = null, talk = false, hosting = false, last = '', boot = '', bootT = 0; /* the seat the host is about to empty: it takes two presses */ const bubbles = new Map<number, { t: string; until: number }>(); const o = c.app.online;
  const out = () => { o.leave(); c.shell.popTo('online'); if (c.shell.top?.id === 'lobby') c.shell.pop(); };
  const share = () => { const url = o.shareUrl(); const nav = navigator as any; if (nav.share && c.app.input.last().kind === 'touch') nav.share({ title: 'CRAB STREET', url }).catch(() => {}); else nav.clipboard?.writeText(url).then(() => c.shell.toast('Link copied. Send it round.', '#15a89f'), () => c.shell.toast(url)); };
  const faces = () => { const e = h('div.faces'); queueMicrotask(() => c.app.facecam?.faces?.(e)); return e; };
  const set = (p: Partial<OnlineOptions>) => { o.setOptions(p); c.shell.refresh(); };
  return {
    id: 'lobby', wall: 'ink', focus0: 'ready', seed: 71,
    enter() { off?.(); off = o.on(e => { if (c.shell.top?.id !== 'lobby') return; if (e.t === 'chat') bubbles.set(e.seat, { t: QUICK_CHAT[e.phrase] ?? '', until: performance.now() + 2800 }); if (e.t === 'joined' || e.t === 'left') { c.shell.toast(`${e.name} ${e.t === 'joined' ? 'turned up' : 'went home'}`, '#15a89f'); c.shell.sfx(e.t === 'joined' ? 'ready' : 'back'); }
      const s = o.state; const sig = JSON.stringify(s && { ...s, ping: 0, seats: s.seats.map(x => x && { ...x, ping: 0 }) }); if (e.t === 'state' && sig === last) return; last = sig; c.shell.refresh(); }); },
    leave() { off?.(); off = null; c.app.facecam?.faces?.(null); },
    onBack() { if (talk || hosting) { talk = hosting = false; c.shell.refresh('ready'); } else out(); },
    prompts: () => [['ok', 'Choose'], ['back', talk || hosting ? 'Close' : 'Leave', () => c.shell.goBack()]],
    tick(dt) { let dirty = false; if (boot && (bootT -= dt) <= 0) { boot = ''; dirty = true; } for (const [k, b] of bubbles) if (performance.now() > b.until) { bubbles.delete(k); dirty = true; } if (dirty) c.shell.refresh(); },
    back() { const s = o.state; return h('div.lb', null, [0, 1].map(t => h('div.half.' + 'lr'[t], { style: `background-color:${s?.teams[t].kit.primary ?? '#333'}` }, h('div.dots', { style: 'inset:auto 0 0 0;height:75%' }), big(s?.teams[t].name ?? '', 'worn')))); },
    view() {
      const s: LobbyState | null = o.state;
      if (!s || s.phase === 'connecting' || s.phase === 'searching' || s.phase === 'closed') return h('div.wait', null, big(s?.error ? 'No luck' : s?.phase === 'searching' ? 'Looking' : 'Hang on', 'worn'), h('p', null, s?.error ? WHY[s.error] : s?.phase === 'searching' ? 'Finding a game with room in it.' : 'Knocking on the server.'), s?.error || s?.phase === 'closed' ? button('ready', 'Back', out, { cls: 'go' }) : null);
      const mine = s.seats[s.mySeat], host = !!mine?.host, opt = s.options, duel = s.seats.length === 2, boss = host && !s.quick && !!o.kick, idle = s.phase === 'lobby' || s.phase === 'starting', left = duel ? [0] : [0, 1, 2], right = duel ? [1] : [3, 4, 5];
      const remove = (i: number, name: string) => { const k = i + name; if (boot !== k) { boot = k; bootT = 4; return c.shell.refresh(); } boot = ''; o.kick!(i); c.shell.refresh('ready'); if (!s.locked) c.shell.toast('Gone. Lock the room if they keep coming back.'); };
      const seat = (i: number) => { const p = s.seats[i], kit = s.teams[left.includes(i) ? 0 : 1].kit; return h('div.seat' + (p?.ready ? '.rd' : '') + (p?.you ? '.you' : ''), { style: `--c:${p?.color ?? '#8b8172'}` },
        p ? fig({ key: 's' + i, look: p.look, kit, pose: p.ready ? 'fistpump' : 'menu', yaw: left.includes(i) ? .3 : -.3, z: i % 3 === 1 ? 2 : 1 }, 'sf') : duel ? h('div.sf.gone.sten', null, 'Nobody yet') : fig({ key: 'b' + i, look: ROSTER[(i * 5 + 2) % ROSTER.length].look, kit, pose: 'idle', yaw: left.includes(i) ? .3 : -.3, z: 1, dim: true }, 'sf'),
        bubbles.has(i) ? h('div.bub', null, bubbles.get(i)!.t) : null,
        p && boss && idle && !p.you ? foc(h('div.sn.rm', { 'aria-label': `Remove ${p.name}` }, h('b', null, boot === i + p.name ? 'Sure?' : p.name), h('span', null, boot === i + p.name ? 'Press again to remove' : !p.connected ? 'Dropped out' : p.ready ? 'Ready' : 'Faffing about'), h('em', null, 'Remove')), { k: 'seat' + i, ok: () => remove(i, p.name) })
          : p ? h('div.sn', null, h('b', null, p.name), h('span', null, !p.connected ? 'Dropped out' : p.ready ? 'Ready' : 'Faffing about', p.host ? ', host' : ''), h('i', { 'data-ping': i }, p.ping >= 0 ? p.ping + ' ms' : ''))
          : foc(h('div.sn.open', null, h('b', null, 'Sit here'), h('span', null, duel ? 'Send them the link' : 'Bot for now')), { k: 'seat' + i, ok: () => o.setSeat(i) })); };
      const panel = hosting ? sheet('hopt', 'tb', null, h('div.rows', { 'data-scroll': 'h' },
        option('o-mode', 'Game', MODES.map(m => ({ id: m.id, name: m.name })), opt.mode, v => { const m = modeById(v); set({ mode: m.id, target: m.target, seconds: m.seconds }); }), option('o-court', 'Court', COURTS.map(x => ({ id: x.id, name: x.name })), opt.court, v => set({ court: v })),
        option('o-time', 'Weather', [{ id: 'default' as const, name: 'The usual' }, { id: 'alt' as const, name: COURTS.find(x => x.id === opt.court)!.alt }], opt.time, v => set({ time: v })), option('o-diff', 'Bots', DIFFS.map(d => ({ id: d.id, name: d.name })), opt.difficulty, v => set({ difficulty: v })),
        toggle('o-pow', 'Power-ups', opt.powerups, v => set({ powerups: v })), option('o-ball', 'Ball', BALLS.filter(b => profile.owns('ball', b.id)).map(b => ({ id: b.id, name: b.name })), opt.ball, v => set({ ball: v })), toggle('o-open', 'Let strangers in', opt.open, v => set({ open: v })), button('ready', 'Done', () => { hosting = false; c.shell.refresh('opts'); })))
        : talk ? sheet('chat', 'tb', null, QUICK_CHAT.map((q, i) => button('q' + i, q, () => { o.chat(i); talk = false; c.shell.refresh('chat'); }, { cls: 'light' }))) : null;
      return h('div.lobby', null, h('div.seats' + (duel ? '.duel' : ''), null, h('div.side', null, left.map(seat)), h('div.side', null, right.map(seat))),
        sheet('ltop', 'b', null, h('div.code', null, h('span.sten', null, 'Room'), big(s.code)), foc(h('div.lk', null, 'Copy link'), { k: 'share', ok: share }), boss && o.setLocked ? foc(h('div.lk' + (s.locked ? '.shut' : ''), { 'aria-pressed': !!s.locked }, s.locked ? 'Locked. Let people in' : 'Lock the room'), { k: 'lock', ok: () => o.setLocked!(!s.locked) }) : s.locked ? h('div.sten', null, 'Locked') : null, h('div.lset', null, h('b', null, `${duel ? 'Duel. ' : ''}${modeById(opt.mode).name}, ${COURTS.find(x => x.id === opt.court)!.name}`), h('span', null, `${opt.time === 'alt' ? COURTS.find(x => x.id === opt.court)!.alt + '. ' : ''}${DIFFS.find(d => d.id === opt.difficulty)!.name} bots. ${opt.powerups ? 'Power-ups on.' : 'No power-ups.'}`))),
        panel, h('div.lact', null, s.phase === 'starting' ? h('div.cnt.big', null, String(s.countdown)) : button('ready', mine?.ready ? 'Not ready' : 'Ready', () => o.setReady(!mine?.ready), { cls: 'go' }), host ? button('start', 'Kick off', () => o.start(), { off: s.phase !== 'lobby' }) : null, host ? button('opts', 'Match settings', () => { hosting = !hosting; talk = false; c.shell.refresh(hosting ? 'o-mode' : 'opts'); }) : null,
          button('char', 'Character', () => c.go.people(x => { profile.data.active = x; profile.save(); o.setLook(me()); c.shell.pop(); })), c.app.facecam ? button('cam', c.app.facecam.label(), () => c.shell.push(c.app.facecam!.screen(c.shell))) : null, button('chat', 'Say something', () => { talk = !talk; hosting = false; c.shell.refresh(talk ? 'q0' : 'chat'); })),
        c.app.facecam?.faces ? faces() : null, s.autoStart ? h('div.auto.sten', null, `Starts in ${s.autoStart}`) : null);
    },
  };
}
export { g };
