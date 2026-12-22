import type { Screen } from '../shell.ts';
import { CRAB, SCRIB, torn } from '../art.ts';
import { big, button, fig, foc, h, html, scrawl, sheet, tape } from '../kit.ts';
import { purse, type Ctx } from '../ctx.ts';
import { fighterOf, rosterFighter } from '../match.ts';
import { profile } from '../../profile.ts';
import { crewById } from '../content/teams.ts';
import { TOUR } from '../content/tour.ts';
import { TRACKS } from '../../audio/tracklist.ts';
import { DRILLS } from '../content/drills.ts';

export function title(c: Ctx, onward: () => void): Screen {
  let gone = false; const go = () => { if (gone) return; gone = true; c.app.audio.unlock(); c.shell.sfx('go'); onward(); };
  const trio = ['roxy', 'clawd', 'mele'].map(rosterFighter);
  return {
    id: 'title', wall: 'orange', seed: 3, prompts: () => [], enter() { gone = false; },
    onMenu(e) { if (!e.repeat) go(); return true; },
    back: () => h('div.tb', null, h('div.sun', { style: '--c:var(--ink);opacity:.9' }), h('div.dots', { style: '--c:var(--cool)' }), big('Crab', 't-crab worn mis')),
    view: () => h('div.title', { onclick: go },
      fig({ key: 'a', look: trio[0].look, kit: crewById('krd').kit, pose: 'taunt', yaw: .35, z: 1 }, '', 'left:26rem;width:24rem;height:47rem'),
      fig({ key: 'b', look: trio[1].look, kit: crewById('krd').kit, pose: 'menu', yaw: 0, z: 3 }, '', 'left:46rem;width:27rem;height:44rem'),
      fig({ key: 'c', look: trio[2].look, kit: crewById('krd').kit, pose: 'idle', yaw: -.35, z: 2 }, '', 'left:69rem;width:26rem;height:48rem'),
      h('div.tb', null, big('Street', 't-street worn mis')), html(CRAB()), h('div.bill.sten', null, 'Three a side', h('br'), 'No refs, no shin pads'), h('div.scrawl.fault', null, 'every goal is', h('br'), "Dave's fault"),
      sheet('press.s-ink', 't', null, h('b', null, c.app.input.last().kind === 'touch' ? 'Tap anywhere' : 'Press any button'))),
  };
}

const MODES: { k: string; name: string; d: string; go: (c: Ctx) => void; cast: string[]; word: string }[] = [
  { k: 'solo', name: 'Solo', d: 'You run the whole team.', go: c => c.go.solo(), cast: ['me'], word: 'You, all of you' },
  { k: 'same', name: 'Same Screen', d: 'Two pads, one couch.', go: c => c.go.same(), cast: ['me', 'zeke'], word: 'Mind the elbows' },
  { k: 'online', name: 'Online', d: 'A crew of six, or a duel. Friends or strangers.', go: c => c.go.online(), cast: ['priya', 'me', 'gordon'], word: 'Six of you' },
  { k: 'tour', name: 'The Tour', d: 'Twelve crews, three courts, two butlers.', go: c => c.go.tour(), cast: ['clawd', 'dave'], word: 'Head south' },
  { k: 'training', name: 'Training', d: 'Learn it here. Embarrass someone later.', go: c => c.go.training(), cast: ['dave'], word: 'From the top' },
];
export function main(c: Ctx): Screen {
  let at = MODES.find(m => m.k === c.shell.focusKey) ?? MODES[0];
  const cast = () => { const w = 44 / at.cast.length; return at.cast.map((id, i) => { const f = id === 'me' ? fighterOf(profile.data.active) : rosterFighter(id); const wide = Math.max(22, w + 8), x = at.cast.length === 1 ? 10 : i * (44 - wide) / (at.cast.length - 1) + 2;
    return fig({ key: 'm' + i, look: f.look, kit: crewById(profile.data.quick.home).kit, pose: 'menu', yaw: at.cast.length === 1 ? -.25 : (at.cast.length - 1) / 2 * .3 - i * .3, z: id === 'me' ? 5 : i }, '', `position:absolute;right:${x}rem;bottom:3.6rem;width:${wide}rem;height:${at.cast.length > 2 ? 44 : 48}rem`); }); };
  const pick = (m: typeof at) => { if (at === m) return; at = m; c.shell.refresh(m.k); };
  return {
    id: 'main', wall: 'paper', focus0: 'solo', seed: 21,
    onBack() { /* nowhere further back than here */ },
    prompts: () => [['ok', 'Choose']],
    back: () => h('div.mb', null, h('div.col', { style: `clip-path:${torn(5, 'l', 1.6)}` }, h('div.sun', { style: '--c:var(--ink)' })), big(at.word, 'word worn mis')),
    view: () => h('div.main', null,
      h('div.mast', null, html(CRAB()), big('Crab Street', 'worn')),
      h('div.modes', null, MODES.map((m, i) => foc(h('div.mode', { style: `margin-left:${[0, 1.4, .3, 1.8, .7][i]}rem` }, ...sheet('', 'trb').childNodes, h('div.num', null, String(i + 1)), big(m.name), h('div.d', null, m.k === 'tour' && profile.data.tour.length ? `${profile.data.tour.length} of ${TOUR.length} crews beaten.` : m.k === 'training' && profile.data.drills.length ? `${profile.data.drills.length} of ${DRILLS.length} lessons done.` : m.d)), { k: m.k, ok: () => m.go(c), onfocus: () => pick(m) }))),
      h('div.subs', null, button('people', 'Characters', () => c.go.people()), button('locker', 'Locker', () => c.go.locker()), button('settings', 'Settings', () => c.go.settings()), button('howto', 'How to play', () => c.go.howto(), { cls: 'light' }), button('credits', 'Credits', () => c.go.credits(), { cls: 'light' })),
      h('div.cast', null, cast()),
      sheet('who.s-white', 'tb', null, tape('left:-3rem;top:-1.3rem;transform:rotate(-24deg)'), purse(), h('div', { style: 'margin-top:.5rem' }, h('b', null, fighterOf(profile.data.active).name), ` is up. ${profile.data.totals.won} won, ${profile.data.totals.played - profile.data.totals.won} explained.`))),
  };
}
export function credits(c: Ctx): Screen {
  return {
    id: 'credits', wall: 'orange', seed: 9,
    back: () => h('div.tb', null, h('div.dots', { style: 'left:0;right:0;bottom:0;height:70%' }), big('Thanks', 't-street worn mis')),
    view: () => h('div', null, sheet('credit', 'trbl', { style: 'position:absolute;left:6rem;top:4rem;width:64rem' }, big('Credits', 'worn'),
      h('p', null, h('b', null, 'Made by '), 'The Colab, for anyone with a ball and a bit of concrete.'),
      h('p', null, h('b', null, 'Type '), 'League Gothic, Barlow Condensed, Big Shoulders Stencil, Covered By Your Grace. SIL Open Font License.'),
      h('p', null, h('b', null, 'Code '), 'three.js, postprocessing and N8AO, with thanks. The full list ships with the source.'),
      h('p', null, h('b', null, 'Music '), TRACKS.map(t => t.title).join(', ') + '. All written for this.'),
      h('p', null, h('b', null, 'People '), 'All made up. If one of them is you, well done.'),
      h('p', null, h('b', null, 'Goalkeeping '), 'Dave. And the other Dave.')), h('div', { style: 'position:absolute;right:8rem;top:8rem;width:26rem;color:var(--ink);--hole:var(--hot)', html: CRAB() }),
      scrawl('sorry about the noise', 'position:absolute;right:10rem;top:30rem;font-size:4rem'), html(SCRIB.under, 'credu')),
  };
}
