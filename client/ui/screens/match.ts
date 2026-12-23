// Screens that sit on top of a match: pause, a missing pad, full time.
import type { Screen } from '../shell.ts';
import type { MatchConfig, MatchState, PlayerStats, Team } from '../../../shared/types.ts';
import { TEAM_SIZE, teamOf } from '../../../shared/constants.ts';
import { crest } from '../art.ts';
import { big, button, fig, g, h, html, scrawl, sheet, tape } from '../kit.ts';
import type { Ctx } from '../ctx.ts';
import { standing } from '../../game/util.ts';
import { credFor, profile } from '../../profile.ts';
import { DIFFS } from '../content/modes.ts';
import { TOUR } from '../content/tour.ts';
import { cosmetic } from '../../../shared/content/cosmetics.ts';

export function pause(c: Ctx, by: string | undefined, resume: () => void, score: string): Screen {
  const online = c.meta?.kind === 'online'; let sure = false;
  const leave = () => { if (!sure && online) { sure = true; c.shell.refresh(); return; } const k = c.meta?.kind; c.quitTo(k === 'tour' ? 'tour' : k === 'training' ? 'training' : k === 'same' ? 'same' : k === 'online' ? 'online' : 'solo'); };
  const who = c.meta?.plan?.humans.find(x => x.deviceId === by), many = (c.meta?.plan?.humans.length ?? 1) > 1;
  return {
    id: 'pause', wall: 'none', focus0: 'resume', seed: 131, onBack: resume,
    // In a shared match the person who paused runs the menu; anyone may unpause.
    onMenu(e) { if ((e.pause || e.k === 'start') && !e.repeat) { resume(); return true; } return many && !!who && e.device !== by && e.device !== 'touch'; },
    prompts: () => [['ok', 'Choose'], ['back', 'Play on', resume]],
    view: () => h('div.pausew', null, sheet('pp', 'trb', null, big(online ? 'Quick word' : 'Paused', 'worn'), h('p', null, online ? 'The others are still playing. Hurry up.' : `${score}${many && who ? ` ${who.name} stopped it.` : ''}`),
      h('div.stackb', null, button('resume', 'Play on', resume, { cls: 'go' }), online && c.app.online.state?.claim === 0 && c.app.online.claimWin ? button('claim', 'Take the win', () => { c.app.online.claimWin!(); resume(); }, { note: 'They have gone' }) : null, online ? null : button('again', 'Start again', () => c.again()), button('settings', 'Settings', () => c.go.settings()), online && c.app.facecam ? button('cam', c.app.facecam.label(), () => c.shell.push(c.app.facecam!.screen(c.shell))) : null, button('howto', 'Moves', () => c.go.howto('skills')), button('quit', sure ? 'Sure? They will talk' : 'Leave', leave, { cls: 'light' }))), tape('left:44rem;top:3rem;transform:rotate(6deg)')),
  };
}
/** One pad has gone. Its owner can come back, borrow something else, or leave it to the bots. Nobody else's buttons do anything but help. */
export function lost(c: Ctx, slot: number, deviceId: string, done: (to: string | null) => void): Screen {
  const human = c.meta?.plan?.humans[slot], name = c.app.input.device(deviceId)?.name ?? 'Pad', inUse = new Set(c.devices.filter(d => d.slot !== slot).map(d => d.deviceId)), solo = (c.meta?.plan?.humans.length ?? 1) < 2, color = human?.color ?? '#ffd23f';
  return {
    id: 'lost', wall: 'none', focus0: 'bots', seed: 141, prompts: () => [], onBack() {},
    onMenu(e) {
      if (e.repeat) return true;
      if (!inUse.has(e.device) && e.device !== 'touch') { if (e.k === 'ok' || e.k === 'start') done(e.device); return true; } // a spare device pressing OK takes the seat
      return false;
    },
    view: () => h('div.pausew', null, sheet('lostp', 'trbl', { style: `--hc:${color}` }, h('div.sten', null, solo ? 'Your pad' : `Player ${human?.name ?? slot + 1}`), big('Pad gone', 'worn'), h('p', null, h('b', null, name), ' dropped out. Plug it back in, or wake it up with any button.'),
      h('div.alt2s', null, c.app.input.devices().filter(d => !inUse.has(d.id) && d.kind !== 'touch').map(d => h('div.join', { onclick: () => done(d.id) }, g('ok', d.id), h('div', null, h('b', null, d.id === 'kb1' ? 'Keyboard, left' : d.id === 'kb2' ? 'Keyboard, right' : d.name), h('span', null, 'to use this instead'))))),
      button('bots', solo ? 'Leave the match' : 'Let the bots have it', () => (solo ? c.quitTo('main') : done(null))))),
  };
}

interface Award { t: string; i: number; }
/** `forfeit`: this side won because the other one left, so nobody who left gets a prize. */
function awards(s: MatchState, c: MatchConfig, forfeit: Team | null): Award[] {
  const o = s.stats.map((x, i) => ({ x, i })).filter(q => q.i < TEAM_SIZE * 2 && (forfeit === null || teamOf(q.i) === forfeit)), best = (f: (x: PlayerStats) => number) => o.reduce((a, b) => (f(b.x) > f(a.x) ? b : a)), out: Award[] = [];
  const score = (x: PlayerStats) => x.goals * 5 + x.assists * 3 + x.megs * 2 + x.tackles + x.tricks * .4, add = (t: string, f: (x: PlayerStats) => number, min: number) => { const b = best(f); if (f(b.x) >= min) out.push({ t, i: b.i }); };
  out.push({ t: 'Best on court', i: best(score).i }); add('Close your legs', x => x.megs, 2); add('Tidy', x => x.tackles, 4); add('Shares nicely', x => x.assists, 2); add('Show-off', x => x.tricks, 6); void c; return out.slice(0, 4);
}
export function results(c: Ctx, s: MatchState, cfg: MatchConfig): Screen {
  const mySlot = c.devices[0]?.slot ?? 0, def = cfg.controllers.find(k => k.slot === mySlot), team = def?.team ?? 0, humans = cfg.controllers.length, forfeit = (c.meta?.kind === 'online' ? c.app.online.state?.forfeit : null) ?? null, draw = forfeit === null && s.score[0] === s.score[1], versus = c.meta?.kind === 'same' && new Set(cfg.controllers.map(k => k.team)).size > 1;
  const win = forfeit ?? (s.score[0] > s.score[1] ? 0 : 1), won = !draw && win === team, bodies = [0, 1, 2].map(i => team * TEAM_SIZE + i).filter(i => def?.scope !== 'player' || i === def.body);
  const mine = bodies.reduce((a, i) => { for (const k in a) (a as any)[k] += (s.stats[i] as any)[k]; return a; }, { goals: 0, assists: 0, shots: 0, tackles: 0, megs: 0, tricks: 0, saves: 0, passes: 0, points: 0 } as PlayerStats);
  const tm = c.meta?.kind === 'tour' ? TOUR.find(x => x.id === c.meta!.tourId) : undefined, first = !!tm && won && !profile.data.tour.includes(tm.id); const pay = credFor(mine, won, DIFFS.find(d => d.id === cfg.difficulty)?.pay ?? 1); let gift = '';
  // Paid once, here, and only here: a rebuilt screen never pays again.
  if (tm && won) { const n = first ? tm.cred : Math.round(tm.cred / 4); pay.lines.push([first ? 'Tour prize' : 'Tour, again', n]); pay.total += n; if (first) { profile.data.tour.push(tm.id); if (tm.item) { profile.grant(tm.item.slot, tm.item.id); gift = cosmetic(tm.item.slot as any, tm.item.id)?.name ?? ''; } } }
  const t = profile.data.totals; t.played++; if (won) t.won++; t.goals += mine.goals; t.assists += mine.assists; t.tackles += mine.tackles; t.megs += mine.megs; t.tricks += mine.tricks; profile.earn(pay.total);
  const word = draw ? 'Level' : versus ? `${cfg.teams[win].name}` : won ? 'You beauty' : 'Dave\'s fault', star = awards(s, cfg, forfeit), hero = star[0].i, line = cfg.lineup[hero], online = c.meta?.kind === 'online'; let shown = 0, voted = false;
  const again = () => { if (online) { voted = true; c.app.online.rematch(); c.shell.refresh(); } else c.again(cfg); }; let off: (() => void) | null = null;
  return {
    id: 'results', wall: won || versus ? 'orange' : 'ink', focus0: tm && won ? 'next' : 'again', seed: 151, onBack() { c.quitTo(online ? 'online' : c.meta?.kind === 'training' ? 'training' : c.meta?.kind === 'tour' ? 'tour' : 'main'); },
    enter() { if (online) off = c.app.online.on(e => { if (e.t === 'state' && e.state.phase === 'lobby' && c.shell.top?.id === 'results') c.go.lobby(); else if (e.t === 'state' && c.shell.top?.id === 'results') c.shell.refresh(); }); }, leave() { off?.(); },
    tick(dt) { if (shown >= pay.total) return; shown = Math.min(pay.total, shown + Math.max(1, pay.total * dt / .8)); const e = document.getElementById('credsum'); if (e) e.textContent = '+' + Math.round(shown); if (shown >= pay.total) c.shell.sfx('coin'); },
    prompts: () => [['ok', 'Choose'], ['back', 'Done', () => c.shell.goBack()]],
    back: () => h('div.tb', null, h('div.dots', { style: 'left:0;right:0;bottom:0;height:75%;--c:' + (won || versus ? 'var(--ink)' : 'var(--hot)') }), h('div.stand'), big(word, 'rw worn mis')),
    view: () => h('div.results', null, h('div.rs', null, [0, 1].map(i => h('div.rt', { style: `background:${cfg.teams[i].kit.primary};color:${cfg.teams[i].kit.secondary}` }, html(crest(cfg.teams[i].kit.crest)), h('span', null, cfg.teams[i].short), big(String(s.score[i]))))),
      sheet('rtab', 'trbl', null, h('div.rr.hd', null, ['', 'Goals', 'Assists', 'Tackles', 'Megs', 'Tricks'].map(x => h('span', null, x))), [0, 1, 2, 3, 4, 5].map(i => { const ctl = cfg.controllers.find(k => (k.scope === 'player' ? k.body === i : s.controls.find(q => q.slot === k.slot)?.body === i)), x = s.stats[i]; return h('div.rr' + (i === 3 ? '.cut' : ''), { style: `--t:${cfg.teams[teamOf(i)].kit.primary}` }, h('b', null, cfg.lineup[i].name, ctl && humans > 1 ? h('i', { style: `background:${ctl.color}` }, ctl.name) : null), [x.goals, x.assists, x.tackles, x.megs, x.tricks].map(v => h('span' + (v ? '' : '.z'), null, String(v)))); })),
      fig({ key: 'hero', look: line.look, kit: cfg.teams[teamOf(hero)].kit, pose: standing(line.celebration, hero), yaw: -.2 }, '', 'position:absolute;right:16.5rem;bottom:5rem;width:26rem;height:46rem'),
      h('div.aw', null, star.map((a, i) => h('div.awd.pop', { style: `transform:rotate(${[-2, 1.5, -1, 2][i]}deg)` }, h('span.sten', null, a.t), h('b', null, cfg.lineup[a.i].name)))),
      sheet('pay.s-white', 'trbl', null, h('div.sten', null, 'Cred'), pay.lines.map(l => h('div.pl', null, h('span', null, l[0]), h('b', null, (l[1] < 0 ? '' : '+') + l[1]))), h('div.big', { id: 'credsum' }, '+' + Math.round(shown)), gift ? scrawl('and a ball: ' + gift) : null),
      tm ? h('div.rq', null, scrawl(`"${won ? tm.won : tm.lost}"`)) : forfeit !== null ? h('div.rq', null, scrawl(won ? 'They walked off. It is yours, whatever that says.' : 'You were gone too long. They took the win.')) : null,
      h('div.ract', null, tm && won ? button('next', 'Next crew', () => c.quitTo('tour'), { cls: 'go' }) : null, button('again', online && voted ? 'Waiting on them' : tm && !won ? 'Another go' : online ? 'Rematch' : 'Again', again, { cls: tm && won ? '' : 'go' }), online && c.app.online.state?.seats[c.app.online.state.mySeat]?.host && c.app.online.toLobby ? button('lob', 'Back to the room', () => c.app.online.toLobby!()) : null, button('done', 'Done', () => c.shell.goBack(), { cls: 'light' }))),
  };
}
