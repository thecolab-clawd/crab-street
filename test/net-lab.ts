// Measures how an online match looks to the people in it: every drawn frame is compared with what the server later says that moment was.
// Same seeds, same scripted people, so two versions of the client can be compared.  node tools/netbots.mjs --lab [--format duel] [--rtt 0,80] [--seeds 1,2,3]
import { Room } from '../server/room.ts'; import { quantile, room, rng, World, type Net } from './net-harness.ts';
import { BTN, Phase, type MatchState } from '../shared/types.ts'; import { OUTFIELD } from '../shared/constants.ts'; import type { Format } from '../shared/net/protocol.ts';

export interface LabArgs { format: Format; rtts: number[]; seeds: number[]; seconds: number; quiet?: boolean; }
interface Truth { b: number[]; own: number; phase: number; p: number[]; ctl: number[]; }
interface Frame { t: number; at: number; b: number[]; own: number; p: number[]; ctl: number; phase: number; }
const KEEP = ['tackle', 'touch', 'pass', 'lob', 'shot', 'super', 'slide', 'skill', 'shove', 'swap', 'bounce', 'wall', 'cage', 'post'];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Numbers for one match, summed or listed so several can be pooled. */
export class Tally {
  mins = 0; ball: number[] = []; ballFeet: number[] = []; ballAir: number[] = []; other: number[] = []; me: number[] = []; jolt: number[] = []; side: number[] = []; joltOther: number[] = []; joltMe: number[] = [];
  fixBall: number[] = []; fixMe: number[] = []; fixOther: number[] = []; ghosts = 0; ghostBy: Record<string, number> = {}; late: number[] = []; resim: number[] = []; ahead: number[] = [];
  ownFlips = 0; ownBlips = 0; ownWrong = 0; frames = 0; swWait: number[] = []; swWrong = 0; swLen: number[] = []; swBack = 0; swTrue = 0; swDisagree = 0; asked = 0;
}
export function play(format: Format, net: Net, seed: number, seconds: number, into: Tally, tune?: (s: any) => void) {
  const dice = Room.dice; Room.dice = () => seed * 7907 + 13; const w = new World(net, seed);
  try {
    const ps = room(w, format === 'duel' ? 2 : 6, { format, mode: 'timed', target: 0, seconds }), r = [...w.rooms.all()][0], m = r.match!, truth: Truth[] = [], kinds = new Map<string, number>();
    const step = m.step.bind(m), keep = () => { const s = m.state; truth[s.tick] = { b: [s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.ball.vz], own: s.ball.owner, phase: s.phase, p: s.players.flatMap(p => [p.x, p.z]), ctl: s.controls.map(c => c.body) }; };
    m.step = () => { step(); keep(); }; m.onEvents = e => { for (const x of e) kinds.set(x.k, (kinds.get(x.k) ?? 0) + 1); };
    const seen = ps.map((p, n) => {
      const list: Frame[] = [], q = rng(seed * 101 + n), script = p.brain!, heard = new Map<string, number>(); let hold = 0, want = -1, since = 0; tune?.(p.session); // the scripts act on the server's state, never on the picture: that way every version of the client is shown the very same match
      p.brain = (s, me) => { const x = script(s, me), c = s.controls.find(k => k.slot === p.session!.localSlots[0])!; if (format === 'duel' && s.phase === Phase.Play) { if (hold > 0) { hold--; x.buttons |= BTN.SWITCH; } else if (q() < .01) { hold = 4; x.buttons |= BTN.SWITCH; into.asked++; const v = p.session!.view(), k = v.controls.find(z => z.slot === c.slot); if (k && k.next >= 0 && !(k.prevButtons & BTN.SWITCH)) { want = k.body; since = p.frames; } } } return x; };
      p.watch = (s, v, ev) => {
        const a = s as any, k = v.controls.findIndex(c => c.slot === s.localSlots[0]), t = a.tick - 1 + a.alpha; if (a.tick < 1) return;
        if (want >= 0 && k >= 0 && v.controls[k].body !== want) { into.swWait.push(p.frames - 1 - since); want = -1; } else if (want >= 0 && p.frames - since > 30) { into.swWait.push(30); want = -1; }
        list.push({ t, at: w.t, b: [v.ball.x, v.ball.y, v.ball.z], own: v.ball.owner, p: v.players.flatMap(z => [z.x, z.z]), ctl: k >= 0 ? v.controls[k].body : -1, phase: v.phase }); into.ahead.push(s.stats.ahead);
        for (const e of ev) { heard.set(e.k, (heard.get(e.k) ?? 0) + 1); if (KEEP.includes(e.k)) into.late.push(a.tick - e.tick); }
      };
      return { list, heard, p };
    });
    w.run(15 * 60_000, () => r.phase === 'results');
    for (const [n, { list, heard, p }] of seen.entries()) {
      const s = p.api.session as any; into.fixBall.push(...s.stats.fixBall); into.fixMe.push(...s.stats.fixMe); into.fixOther.push(...s.stats.fixOther); into.ghosts += s.events.ghosts; into.resim.push(s.stats.resimMs / Math.max(1, s.stats.resims)); into.mins += m.state.clock / 3600;
      for (const k of KEEP) into.ghostBy[k] = (into.ghostBy[k] ?? 0) + (heard.get(k) ?? 0) - (kinds.get(k) ?? 0);
      let prev: Frame | null = null, bad = 0, last = -9, before = -9, blipAt = -99, swLast = -1, swFrom = -1, swAt = -99;
      for (const f of list) {
        const i = Math.floor(f.t), u = f.t - i, a = truth[i], b = truth[i + 1]; if (!a || !b || a.phase !== Phase.Play || b.phase !== Phase.Play || f.phase !== Phase.Play) { prev = null; if (bad) into.swLen.push(bad); bad = 0; continue; }
        into.frames++; const at = (l: number[], m: number[], j: number) => lerp(l[j], m[j], u), eb = Math.hypot(f.b[0] - at(a.b, b.b, 0), f.b[1] - at(a.b, b.b, 1), f.b[2] - at(a.b, b.b, 2)); into.ball.push(eb); (b.own >= 0 ? into.ballFeet : into.ballAir).push(eb);
        const mine = b.ctl[n] ?? -1; for (let j = 0; j < OUTFIELD; j++) (j === mine ? into.me : into.other).push(Math.hypot(f.p[j * 2] - at(a.p, b.p, j * 2), f.p[j * 2 + 1] - at(a.p, b.p, j * 2 + 1)));
        if (f.own !== b.own) into.ownWrong++;
        if (f.own !== last) { if (last !== -9) { into.ownFlips++; if (f.own === before && f.t - blipAt < 15) into.ownBlips++; } before = last; last = f.own; blipAt = f.t; }
        if (f.ctl !== b.ctl[n]) { into.swDisagree++; bad++; } else if (bad) { into.swLen.push(bad); into.swWrong++; bad = 0; }
        if (f.ctl !== swLast) { if (f.ctl === swFrom && f.t - swAt < 20) into.swBack++; swFrom = swLast; swLast = f.ctl; swAt = f.t; }
        if (prev && f.at > prev.at) { // how far the drawn motion is from any honest motion: the truth's own movement over the same stretch of match time, had it been drawn smoothly
          const dt = (f.at - prev.at) / 1000, dv = (x: number, x0: number, v: number) => (x - x0) / dt - v, jx = dv(f.b[0], prev.b[0], b.b[3]), jz = dv(f.b[2], prev.b[2], b.b[4]), sp = Math.hypot(b.b[3], b.b[4]); into.jolt.push(Math.hypot(jx, jz)); if (sp > 2) into.side.push(Math.abs(jx * b.b[4] - jz * b.b[3]) / sp);
          for (let j = 0; j < OUTFIELD; j++) { const vx = (b.p[j * 2] - a.p[j * 2]) * 60, vz = (b.p[j * 2 + 1] - a.p[j * 2 + 1]) * 60; (j === mine ? into.joltMe : into.joltOther).push(Math.hypot(dv(f.p[j * 2], prev.p[j * 2], vx), dv(f.p[j * 2 + 1], prev.p[j * 2 + 1], vz))); }
        }
        prev = f;
      }
      for (let i = 1; i < truth.length; i++) if (truth[i] && truth[i - 1] && truth[i].phase === Phase.Play && truth[i].ctl[n] !== truth[i - 1].ctl[n]) into.swTrue++;
    }
    if (w.logs.length) throw new Error(w.logs.join('\n'));
  } finally { w.close(); Room.dice = dice; }
}
const f2 = (x: number) => x.toFixed(2), cm = (x: number) => (x * 100).toFixed(0).padStart(3);
export function report(name: string, t: Tally, format: Format) {
  const q = quantile, perMin = (n: number) => (n / t.mins).toFixed(1);
  console.log(`${name}  (${t.mins.toFixed(0)} player-minutes, ahead ${q(t.ahead, .5)} ticks, resim ${f2(q(t.resim, .5))} ms)`);
  console.log(`  correction p95 cm    me ${cm(q(t.fixMe, .95))}  ball ${cm(q(t.fixBall, .95))}  others ${cm(q(t.fixOther, .95))}`);
  console.log(`  drawn vs truth cm    ball p50 ${cm(q(t.ball, .5))} p95 ${cm(q(t.ball, .95))} (at feet p95 ${cm(q(t.ballFeet, .95))}, loose p95 ${cm(q(t.ballAir, .95))})  others p50 ${cm(q(t.other, .5))} p95 ${cm(q(t.other, .95))}  me p95 ${cm(q(t.me, .95))}`);
  console.log(`  unnatural motion m/s ball p90 ${f2(q(t.jolt, .9))} p99 ${f2(q(t.jolt, .99))}, sideways p90 ${f2(q(t.side, .9))} p99 ${f2(q(t.side, .99))}  others p90 ${f2(q(t.joltOther, .9))} p99 ${f2(q(t.joltOther, .99))}  me p99 ${f2(q(t.joltMe, .99))}`);
  console.log(`  false events a minute ${perMin(t.ghosts)}  ${Object.entries(t.ghostBy).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k + ' ' + perMin(v)).join(', ')}; sound late by p50 ${q(t.late, .5)} p90 ${q(t.late, .9)} ticks`);
  console.log(`  ball owner on screen: wrong ${(t.ownWrong / t.frames * 100).toFixed(1)}% of the time, flips back within 250 ms ${perMin(t.ownBlips)}/min of ${perMin(t.ownFlips)}`);
  if (format === 'duel') console.log(`  switching: pressed ${perMin(t.asked)}/min, on screen after p50 ${q(t.swWait, .5)} p99 ${q(t.swWait, .99)} frames; real switches ${perMin(t.swTrue)}/min, mispredicted ${perMin(t.swWrong)}/min, wrong ${(t.swDisagree / t.frames * 100).toFixed(2)}% of the time, lasting p50 ${q(t.swLen, .5)} p95 ${q(t.swLen, .95)} frames, there and back within 330 ms ${perMin(t.swBack)}/min`);
}
export const NETS = (rtt: number): Net => ({ rtt, jitter: rtt ? 30 : 0, stallEvery: rtt ? 6000 : 0, stallMs: 200 });
export function lab(a: LabArgs) { for (const rtt of a.rtts) { const t = new Tally(); for (const s of a.seeds) play(a.format, NETS(rtt), s, a.seconds, t); report(`${a.format} ${rtt} ms${rtt ? ' + jitter 30 + stalls' : ''}`, t, a.format); } }
