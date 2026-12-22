import type { Screen } from '../shell.ts';
import { crest, SCRIB, torn } from '../art.ts';
import { big, button, fig, foc, g, h, html, scrawl, sheet, tape } from '../kit.ts';
import { head, type Ctx } from '../ctx.ts';
import { fighterOf, rosterFighter, soloDevice, tourPlan, type MatchPlan } from '../match.ts';
import { profile } from '../../profile.ts';
import { STOPS, TOUR } from '../content/tour.ts';
import { DRILLS } from '../content/drills.ts';
import { DIFFS, modeById } from '../content/modes.ts';
import { cosmetic } from '../../../shared/content/cosmetics.ts';
import { crewById, crewInfo } from '../content/teams.ts';

export const tourNext = () => TOUR.find(m => !profile.data.tour.includes(m.id));
/** A marker line down the country: four matches a stop, bosses at the end of each. */
export function tour(c: Ctx): Screen {
  const open = (i: number) => i === 0 || profile.data.tour.includes(TOUR[i - 1].id) || profile.data.tour.includes(TOUR[i].id); let at = Math.max(0, TOUR.indexOf(tourNext() ?? TOUR[0]));
  const play = () => { if (!open(at)) return c.shell.sfx('error'); const m = TOUR[at], me = fighterOf(profile.data.active), plan = tourPlan(m, me, soloDevice(c.app.input.last().id)); c.start(plan, { kind: 'tour', tourId: m.id, plan }); };
  return {
    id: 'tour', wall: 'paper', focus0: TOUR[at].id, seed: 51, prompts: () => [['ok', 'Play'], ['back', 'Back', () => c.shell.goBack()]],
    enter() { at = Math.max(0, TOUR.indexOf(tourNext() ?? TOUR[0])); c.shell.focusKey = TOUR[at].id; },
    back: () => { const m = TOUR[at]; return h('div.tbk', null, h('div.rival', { style: `background-color:${m.kit.primary};clip-path:${torn(61, 'l', 1.4)}` }, h('div.sun', { style: `--c:${m.kit.secondary}` }), h('div.dots', { style: 'inset:auto 0 0 0;height:50%' }))); },
    view() {
      const m = TOUR[at], f = rosterFighter(m.captain), done = profile.data.tour.includes(m.id), ok = open(at), md = modeById(m.mode), item = m.item && cosmetic(m.item.slot as any, m.item.id);
      return h('div.tour', null, head('The Tour', `${profile.data.tour.length} down, ${TOUR.length - profile.data.tour.length} to go.`),
        h('div.stops', null, STOPS.map((s, si) => h('div.stop.w' + si, null, h('div.sh', null, big(s.name), h('span', null, s.line)), h('div.beads', null, TOUR.slice(si * 4, si * 4 + 4).map((x, j) => { const i = si * 4 + j, d = profile.data.tour.includes(x.id), o = open(i);
          return foc(h('div.bead' + (x.boss ? '.boss' : '') + (d ? '.done' : '') + (o ? '' : '.shut'), { style: `--k:${x.kit.primary};--l:${x.kit.secondary}` }, html(crest(x.kit.crest)), h('b', null, x.crew), d ? h('i.sten', null, 'Beaten') : null), { k: x.id, ok: play, onfocus: () => { if (at !== i) { at = i; c.shell.refresh(x.id); } } }); }))))),
        fig({ key: 'riv' + m.captain, look: f.look, kit: m.kit, pose: ok ? 'taunt' : 'idle', yaw: -.2, dim: !ok, bust: false }, '', 'position:absolute;right:6rem;bottom:9rem;width:32rem;height:46rem'),
        sheet('tcard.s-ink', 'tl', null, h('div.sten', null, m.boss ? 'Boss' : `Match ${at + 1}`), big(ok ? m.crew : 'Not yet'), ok ? scrawl(`"${done ? m.won : m.before}"`) : h('p', null, 'Beat the crew before this one.'), ok ? h('p.tm', null, `${md.name === 'First to Five' ? `First to ${m.target}` : m.mode === 'timed' ? `${m.seconds / 60} minutes` : md.name}. ${DIFFS.find(d => d.id === m.difficulty)!.name}.${m.powerups ? '' : ' No power-ups.'}`) : null,
          ok ? h('p.tw', null, h('b', null, `${done ? Math.round(m.cred / 4) : m.cred} Cred`), item && !done ? ` and a ball: ${item.name}` : '') : null));
    },
  };
}
export function trainingPlan(c: Ctx): MatchPlan { const q = profile.data.quick; return { mode: 'training', target: 0, seconds: 0, court: 'mill', time: 'default', ball: profile.data.ball, difficulty: 'kickabout', powerups: false, teams: [crewInfo(crewById(q.home)), crewInfo(crewById(q.away))], humans: [{ deviceId: soloDevice(c.app.input.last().id), team: 0, fighter: fighterOf(profile.data.active), scope: 'team', name: 'You' }] }; }
export function training(c: Ctx): Screen {
  const next = () => DRILLS.findIndex(d => !profile.data.drills.includes(d.id)); let at = Math.max(0, next());
  const go = (drill?: number) => { const plan = trainingPlan(c); c.start(plan, { kind: 'training', drill, plan }); };
  return {
    id: 'training', wall: 'orange', focus0: DRILLS[at].id, seed: 62, back: () => h('div.tb', null, h('div.sun', { style: '--c:var(--ink);left:62rem;top:2rem;width:58rem' }), h('div.dots', { style: '--c:var(--cool);left:0;right:0;bottom:0;height:45%' })),
    view() {
      const d = DRILLS[at], dave = rosterFighter('dave');
      return h('div.train', null, sheet('tp', 'rb', null, head('Training', 'Dave takes the session. Dave has notes.'),
        h('div.dl', null, DRILLS.map((x, i) => foc(h('div.drill' + (profile.data.drills.includes(x.id) ? '.done' : ''), null, h('span.sten', null, String(i + 1)), h('b', null, x.name), h('span', null, `${x.need} ${x.unit}`), profile.data.drills.includes(x.id) ? html(SCRIB.tick, 'x') : null), { k: x.id, ok: () => go(i), onfocus: () => { if (at !== i) { at = i; c.shell.refresh(x.id); } } }))), button('kick', 'Just a kickabout', () => go(), { note: 'No lessons. A ball and a wall.' })),
        fig({ key: 'dave', look: dave.look, kit: null, pose: 'menu', yaw: -.15 }, '', 'position:absolute;right:21rem;bottom:0;width:32rem;height:50rem'),
        sheet('tcard2.s-white', 'trbl', null, big(d.name), h('p', null, d.tell), h('div.keys', null, d.keys.map(([k, t]) => h('div', null, g(k), t)))), tape('right:14rem;top:6rem;transform:rotate(-5deg)', `Lesson ${at + 1}`));
    },
  };
}
