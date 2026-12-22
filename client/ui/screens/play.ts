// Setting up a local match: options, side select, player select, loading card.
import type { Screen } from '../shell.ts';
import type { MenuEvent } from '../../input/types.ts';
import type { Team } from '../../../shared/types.ts';
import { SCRIB, shirt, torn } from '../art.ts';
import { big, button, fig, foc, g, h, html, option, scrawl, sheet, statBars, tape, toggle } from '../kit.ts';
import { choices, head, nickOf, sameActive, step, type Ctx } from '../ctx.ts';
import { fighterOf, soloDevice, type Human, type MatchPlan } from '../match.ts';
import { profile, type Active } from '../../profile.ts';
import { DIFFS, MODES, modeById } from '../content/modes.ts';
import { COURTS } from '../../../shared/content/courts.ts';
import { BALLS } from '../../../shared/content/balls.ts';
import { CREWS, awayKit, crewById, crewInfo, settleKits } from '../content/teams.ts';
import { head3d } from '../heads.ts';
import { HUMAN_COLORS, HUMAN_MARKS } from '../content/names.ts';

/** humans empty = solo. */
export function options(c: Ctx, humans: Human[] = []): Screen {
  const solo = !humans.length, q = profile.data.quick; const put = (k: string, v: unknown) => { (q as any)[k] = v; profile.save(); c.shell.refresh(); };
  const go = () => {
    const m = modeById(q.mode); const me: Human = { deviceId: soloDevice(c.app.input.last().id), team: 0, fighter: fighterOf(profile.data.active), scope: q.scope, name: 'You' };
    const plan: MatchPlan = { mode: m.id, target: m.target, seconds: m.seconds, court: q.court, time: q.time, ball: profile.data.ball, difficulty: q.difficulty, powerups: q.powerups, teams: [crewInfo(crewById(q.home)), crewInfo(crewById(q.away))], humans: solo ? [me] : humans };
    c.start(plan, { kind: solo ? 'solo' : 'same', plan });
  };
  const keys = (e: MenuEvent) => { if (!solo && e.device !== 'touch' && !humans.some(x => x.deviceId === e.device)) return true; if (e.k === 'start' && !e.repeat) { c.shell.sfx('go'); go(); return true; } return false; };
  const crew = (k: 'home' | 'away', d: number) => { const other = q[k === 'home' ? 'away' : 'home']; let i = CREWS.findIndex(x => x.id === q[k]); do i = (i + d + CREWS.length) % CREWS.length; while (CREWS[i].id === other); put(k, CREWS[i].id); };
  /** A picture you flick through: left and right change it, OK takes the next. */
  const card = (k: string, label: string, name: string, top: (Node | string)[], color: string, turn: (d: number) => void) => foc(h('div.pkc', { style: `--k:${color}`, role: 'spinbutton', 'aria-label': label, 'aria-valuetext': name }, h('span.sten', null, label), h('div.top', null, top), h('div.lab', null, h('i.ar.l', { onclick: (e: Event) => { e.stopPropagation(); turn(-1); } }), h('b', null, name), h('i.ar.r'))), { k, ok: () => turn(1), lr: d => turn(d) });
  const wash = (kit: { primary: string }) => (kit.primary === '#f3efe4' || kit.primary === '#1d1f24' ? '#15a89f' : '#d9cbb0');
  const side = () => { const court = COURTS.find(x => x.id === q.court)!, me = fighterOf(profile.data.active), [home, away] = settleKits(crewInfo(crewById(q.home)), crewInfo(crewById(q.away)));
    return [h('div.kick', null, button('go', 'Kick off', go, { cls: 'go' })), h('div.where', { style: `clip-path:${torn(31, 'trbl', .5)}` }, big(court.name), h('span', null, court.place + (q.time === 'alt' ? `. ${court.alt}.` : ''))),
      solo ? fig({ key: 'me', look: me.look, kit: home.kit, pose: 'menu', yaw: -.2 }, '', 'position:absolute;right:19rem;bottom:0;width:30rem;height:48rem') : null, h('div.versus', null, [home, away].map((t, i) => h('div.vs', null, html(shirt(t.kit)), i ? null : h('u', null, 'v'))))]; };
  const modeRow = () => option('mode', 'Game', MODES.map(m => ({ id: m.id, name: m.name, note: m.blurb })), q.mode, v => put('mode', v));
  const diffRow = () => option('diff', humans.length > 1 && new Set(humans.map(x => x.team)).size > 1 ? 'Bots' : 'Difficulty', DIFFS.map(d => ({ id: d.id, name: d.name, note: `${d.blurb} Cred x${d.pay}` })), q.difficulty, v => put('difficulty', v));
  /** Everything that needs reading rather than looking at. */
  const more = (): Screen => ({
    id: 'more', wall: 'court', focus0: 'mode', seed: 6, court: () => ({ id: q.court, time: q.time }), onMenu: keys, prompts: () => [['navLR', 'Change'], ['start', 'Kick off', go], ['back', 'Back', () => c.shell.goBack()]],
    view() { const court = COURTS.find(x => x.id === q.court)!; return h('div.setup', null, sheet('panel', 'r', null, head('Options', solo ? 'It remembers.' : 'Agree on something.'), h('div.rows', { 'data-scroll': 'rows' },
      modeRow(),
      solo && option('scope', 'Control', [{ id: 'team' as const, name: 'Whole team', note: 'One at a time. Switch when you like.' }, { id: 'player' as const, name: 'One player', note: 'Stay in one body. Shout for the ball.' }], q.scope, v => put('scope', v)),
      option('time', 'Weather', [{ id: 'default' as const, name: 'The usual' }, { id: 'alt' as const, name: court.alt }], q.time, v => put('time', v)),
      diffRow(),
      toggle('pow', 'Power-ups', q.powerups, v => put('powerups', v), q.powerups ? 'Pies, sheep, a gumboot.' : 'Just football, then.'),
      option('ball', 'Ball', BALLS.filter(b => profile.owns('ball', b.id)).map(b => ({ id: b.id, name: b.name, note: b.blurb })), profile.data.ball, v => { profile.data.ball = v; put('ball2', 0); }))), side()); },
  });
  return {
    id: solo ? 'solo' : 'options', wall: 'court', focus0: 'go', seed: 5, court: () => ({ id: q.court, time: q.time }), onMenu: keys,
    prompts: () => [['ok', 'Choose'], ['start', 'Kick off', go], ['back', 'Back', () => c.shell.goBack()]],
    view() {
      const me = fighterOf(profile.data.active), mine = choices(), at = mine.findIndex(a => sameActive(a, profile.data.active)), home = crewById(q.home), away = crewById(q.away), md = modeById(q.mode);
      const crewCard = (k: 'home' | 'away', label: string, t: typeof home) => card(k, label, t.name, [html(shirt(t.kit)), html(shirt(awayKit(t.kit), 'shirt alt'))], wash(t.kit), d => crew(k, d));
      return h('div.setup', null,
        sheet('panel', 'r', null, head(solo ? 'Solo' : 'The match', solo ? 'Quick game. No strings, some bruises.' : 'Agree on something.'),
          h('div.quick', null, h('div.sten', null, 'Where'), h('div.cts', null, COURTS.map(x => foc(h('div.ct' + (x.id === q.court ? '.cur' : ''), { style: `background-image:url(courts/${x.id}-${q.time}.jpg)` }, h('b', null, x.name)), { k: 'ct-' + x.id, ok: () => put('court', x.id) }))),
            solo ? h('div.sten', null, 'Who') : null, solo ? h('div.trio', null, card('who', 'You', me.name.split(' ')[0], [head3d(me.look, home.kit)], 'var(--cool)', d => { profile.data.active = mine[(at + d + mine.length) % mine.length]; put('scope', q.scope); }), crewCard('home', 'Your crew', home), crewCard('away', 'Their crew', away)) : h('div', null, modeRow(), diffRow()),
            h('div.optb', null, button('more', 'Options', () => c.shell.push(more())), h('span', null, `${md.name}. ${DIFFS.find(d => d.id === q.difficulty)!.name}. Power-ups ${q.powerups ? 'on' : 'off'}.`)))),
        side());
    },
  };
}

interface Joined { id: string; side: -1 | 0 | 1; lock: boolean; color: number; }
const pads = (c: Ctx) => c.app.input.devices().filter(d => d.kind !== 'touch');
/** Press to join, then slide yourself to a side. Every event is routed by device; nobody can move anyone else. */
export function sides(c: Ctx): Screen {
  const on: Joined[] = []; const redraw = () => c.shell.refresh(); let off: (() => void) | null = null;
  const next = () => {
    const play = on.filter(j => j.side !== 0); if (!play.length || on.some(j => !j.lock)) return;
    c.shell.sfx('ready'); c.shell.push(pick(c, play.map(j => ({ deviceId: j.id, team: (j.side < 0 ? 0 : 1) as Team, color: HUMAN_COLORS[j.color], name: HUMAN_MARKS[j.color] }))));
  };
  const act = (id: string, k: MenuEvent['k']) => {
    const j = on.find(x => x.id === id);
    if (!j) {
      if (k === 'ok' || k === 'start') { if (on.length >= 6) return c.shell.toast('Six is plenty.'); const color = [0, 1, 2, 3, 4, 5].find(i => !on.some(x => x.color === i))!; const n = (s: number) => on.filter(x => x.side === s).length; on.push({ id, side: n(-1) <= n(1) && n(-1) < 3 ? -1 : n(1) < 3 ? 1 : 0, lock: false, color }); c.shell.sfx('ready'); c.app.input.rumble(id, .5, .6, 140); redraw(); }
      else if (k === 'back' && !on.length) c.shell.pop(); return;
    }
    if (k === 'back') { if (j.lock) j.lock = false; else on.splice(on.indexOf(j), 1); c.shell.sfx('back'); return redraw(); }
    if (j.lock) return; 
    if (k === 'left' || k === 'right') { const s = Math.max(-1, Math.min(1, j.side + (k === 'left' ? -1 : 1))) as -1 | 0 | 1; if (s === j.side) return; if (s && on.filter(x => x.side === s).length >= 3) return c.shell.sfx('error'); j.side = s; c.shell.sfx('move'); redraw(); }
    else if (k === 'ok' || k === 'start') { j.lock = true; c.shell.sfx('toggle'); redraw(); next(); }
  };
  return {
    id: 'sides', wall: 'paper', seed: 12,
    enter() { on.forEach(j => { j.lock = false; }); off = c.app.input.onChange(e => { if (e.t === 'disconnected') { const i = on.findIndex(j => j.id === e.device.id); if (i >= 0) on.splice(i, 1); } if (e.t !== 'last' && e.t !== 'bindings' && c.shell.top?.id === 'sides') redraw(); }); }, leave() { off?.(); },
    onMenu(e) { if (e.device !== 'touch' && !e.repeat) act(e.device, e.k); return true; },
    prompts: () => [['back', on.length ? 'Drop out' : 'Back', () => (on.length ? (on.length = 0, redraw()) : c.shell.pop())]],
    back: () => h('div.sb', null, h('div.half.l', null, h('div.dots', { style: 'inset:auto 0 0 0;height:75%' })), h('div.half.r', null, h('div.dots', { style: 'inset:auto 0 0 0;height:75%' })), big('Left', 'sl worn'), big('Right', 'sr worn')),
    view() {
      const wait = pads(c).filter(d => !on.some(j => j.id === d.id)), n = (s: number) => on.filter(j => j.side === s).length, same = on.length > 1 && (n(-1) === 0 || n(1) === 0) && n(0) < on.length - 1;
      return h('div.sides', null, h('div.stitle', null, big('Pick a side', 'worn')),
        h('div.lanes', null, on.map(j => { const d = c.app.input.device(j.id)!;
          return h('div.lane', null, h('div.token' + (j.lock ? '.lock' : ''), { style: `--c:${HUMAN_COLORS[j.color]};--s:${j.side}`, 'data-dev': j.id }, h('i.ar.l' + (j.side < 0 ? '.no' : '')), h('div', null, h('b', null, HUMAN_MARKS[j.color]), h('span', null, d.name)), j.lock ? h('em', null, j.side ? 'In' : 'Out') : g('ok', j.id), h('i.ar.r' + (j.side > 0 ? '.no' : '')))); })),
        on.some(j => !j.side) || on.length === 0 ? h('div.mid.sten', null, 'Middle sits out') : null,
        h('div.joiners', null, wait.map(d => h('div.join', { 'data-dev': d.id, onclick: () => act(d.id, 'ok') }, g('ok', d.id), h('div', null, h('b', null, d.id === 'kb1' ? 'Keyboard, left half' : d.id === 'kb2' ? 'Keyboard, right half' : d.name), h('span', null, 'to join')))),
          h('div.say', null, on.length === 0 ? 'Press something to wake a pad up.' : on.every(j => j.lock) && on.every(j => !j.side) ? 'Somebody has to play.' : same ? 'Same side: you two against the bots.' : on.length === 1 ? 'One is fine. Two is better.' : 'Slide over, then lock it in.')));
    },
  };
}

type Seat = Pick<Human, 'deviceId' | 'team' | 'color' | 'name'> & { row: number; who: Active; scope: 'team' | 'player'; ready: boolean };
/** One column each. Rows are driven only by that column's device. */
export function pick(c: Ctx, list: Pick<Human, 'deviceId' | 'team' | 'color' | 'name'>[]): Screen {
  const all = choices(), q = profile.data.quick;
  const seats: Seat[] = list.map((l, i) => ({ ...l, row: 0, who: i === 0 ? profile.data.active : step(all, i, i), scope: 'team', ready: false }));
  const crewOf = (t: Team) => (t ? 'away' : 'home') as 'home' | 'away', captain = (s: Seat) => seats.find(x => x.team === s.team) === s;
  const rows = (s: Seat) => (captain(s) ? ['who', 'crew', 'scope', 'ready'] : ['who', 'scope', 'ready']);
  const change = (s: Seat, r: string, d: number) => {
    if (r === 'who') s.who = step(all, all.findIndex(a => sameActive(a, s.who)), d); else if (r === 'scope') s.scope = s.scope === 'team' ? 'player' : 'team';
    else if (r === 'crew') { const k = crewOf(s.team), other = q[k === 'home' ? 'away' : 'home']; let i = CREWS.findIndex(x => x.id === q[k]); do i = (i + d + CREWS.length) % CREWS.length; while (CREWS[i].id === other); q[k] = CREWS[i].id; profile.save(); }
  };
  const act = (s: Seat, k: MenuEvent['k']) => {
    const r = rows(s);
    if (s.ready) { if (k === 'back') { s.ready = false; c.shell.sfx('back'); c.shell.refresh(); } return; }
    if (k === 'back') return c.shell.goBack(); if (k === 'up') s.row = (s.row + r.length - 1) % r.length; else if (k === 'down') s.row = (s.row + 1) % r.length;
    else if (k === 'left' || k === 'right') { if (r[s.row] === 'ready') return; change(s, r[s.row], k === 'left' ? -1 : 1); }
    else if (k === 'start' || (k === 'ok' && r[s.row] === 'ready')) { s.ready = true; s.row = r.length - 1; c.app.input.rumble(s.deviceId, .3, .7, 120); c.shell.sfx('ready'); c.shell.refresh(); if (seats.every(x => x.ready)) done(); return; }
    else if (k === 'ok') s.row++; else return; c.shell.sfx('move'); c.shell.refresh();
  };
  const done = () => c.shell.push(options(c, seats.map(s => ({ deviceId: s.deviceId, team: s.team, color: s.color, name: s.name, fighter: fighterOf(s.who), scope: s.scope }))));
  return {
    id: 'pick', wall: 'ink', seed: 14, enter() { seats.forEach(s => { s.ready = false; }); },
    onMenu(e) { const s = seats.find(x => x.deviceId === e.device); if (s) act(s, e.k); return true; },
    onBack: () => c.shell.pop(), prompts: () => [['back', 'Back', () => c.shell.goBack()]],
    back: () => h('div.washes', null, seats.map(s => h('div', { style: `background-color:${crewById(q[crewOf(s.team)]).kit.primary}` }, h('div.sun', { style: `--c:${crewById(q[crewOf(s.team)]).kit.secondary}` }), h('div.dots')))),
    view: () => h('div.pick.n' + seats.length, null, seats.map((s, i) => {
      const f = fighterOf(s.who), crew = crewById(q[crewOf(s.team)]), r = rows(s), d = c.app.input.device(s.deviceId);
      const line = (k: string, label: string, val: string) => h('div.pr2' + (r[s.row] === k && !s.ready ? '.cur' : ''), { onclick: () => { s.row = r.indexOf(k); change(s, k, 1); c.shell.refresh(); } }, h('span', null, label), h('i.ar.l'), h('b', null, val), h('i.ar.r'));
      return h('div.col' + (s.ready ? '.ready' : ''), { style: `--c:${s.color}`, 'data-dev': s.deviceId }, 
        h('div.tag', null, h('b', null, s.name), h('span', null, d?.name ?? ''), h('span.sten', null, s.team ? 'Right' : 'Left')),
        fig({ key: 'p' + i, look: f.look, kit: crew.kit, pose: s.ready ? 'fistpump' : 'menu', yaw: s.team ? -.25 : .25 }, 'pf'),
        sheet('card', 't', null, h('div.nm', null, big(f.name.split(' ')[0]), nickOf(f.id) ? scrawl(nickOf(f.id)) : null), h('div.mini', null, statBars(f.stats as any)),
          line('who', 'Player', f.name), captain(s) ? line('crew', 'Crew', crew.name) : null, line('scope', 'Control', s.scope === 'team' ? 'Whole team' : 'One player'),
          h('div.rdy' + (r[s.row] === 'ready' && !s.ready ? '.cur' : ''), { onclick: () => { s.row = r.length - 1; act(s, 'ok'); } }, g(s.ready ? 'back' : 'ok', s.deviceId), s.ready ? 'Ready. Undo?' : 'Ready up')), s.ready ? h('div.stamp', null, 'Ready') : null);
    })),
  };
}

const TIPS = ['A held shot is a hard shot. A tapped shot is a pass to Dave.', 'Dave can be nutmegged. He will not discuss it.', 'Walls are free. Pass off them.', 'The same trick twice pays half.', 'Losing the ball loses the combo. Pass first.', 'Jockey before you tackle. Patience is also a skill move.', 'The other Dave stops for tea if you ask nicely.', 'Full meter. Full send. In that order.'];
export function loading(c: Ctx, plan: MatchPlan | null, court: string): Screen & { set(v: number, label?: string): void } {
  let bar: HTMLElement | null = null, lab: HTMLElement | null = null; const tip = TIPS[(Math.random() * TIPS.length) | 0], ct = COURTS.find(x => x.id === court) ?? COURTS[0];
  return {
    id: 'loading', wall: 'teal', seed: 44, prompts: () => [], onMenu: () => true,
    set(v, label) { bar?.style.setProperty('--v', String(v)); if (label && lab) lab.textContent = label; },
    back: () => h('div.tb', null, h('div.dots', { style: 'left:0;right:0;bottom:0;height:80%' })),
    view: () => { bar = h('div.lbar', { style: '--v:.04' }, h('i')); lab = h('span.sten', null, 'Setting up'); const t = plan?.teams;
      return h('div.load', null, big(ct.name, 'lt worn mis'), h('p.lp', null, ct.place), t ? h('div.bout', null, sheet('', 'trbl', { style: `--sk:${t[0].kit.primary};color:${t[0].kit.secondary}` }, big(t[0].name)), h('em', null, 'v'), sheet('', 'trbl', { style: `--sk:${t[1].kit.primary};color:${t[1].kit.secondary}` }, big(t[1].name))) : null, h('div.ltip', null, scrawl(tip)), lab, bar); },
  };
}
export { foc, SCRIB, tape };
