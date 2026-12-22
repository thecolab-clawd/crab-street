// Plays a scripted match through the real system and records it: intensity, a FULL SEND, a goal, pause, replay, golden goal, tab hide.
import fs from 'node:fs';
export default async p => {
  const log = await p.evaluate(async () => {
    const A = globalThis.A, a = A.audio, out = []; const wait = s => new Promise(r => setTimeout(r, s * 1000)), note = m => out.push(m);
    const pl = (x, z, vx) => ({ x, y: 0, z, vx, vy: 0, vz: 0, face: 0, act: 0, actT: 0, actDur: 0, actA: 0, skill: -1, combo: 0 }), s = { tick: 0, phase: 2, phaseT: 0, golden: false, score: [0, 0], heat: [0, 0], ball: { x: 0, y: .13, z: 0, vx: 0, vy: 0, vz: 0, superT: 0, superBy: 0 }, players: [0, 1, 2, 3, 4, 5, 6, 7].map(i => pl(i * 2 - 7, i - 4, i < 6 ? 5 : 0)) }, c = { court: 'krd', time: 'default', lineup: Array(8).fill({ superId: 'comet' }) };
    a.onEvent({ k: 'goal', tick: 0, p: 0, q: -1, x: 0, y: 0, z: 0, v: 1, id: 0 }, s, c); a.ui('move'); a.setIntensity(.2); a.update(.016, s, .2, c); a.matchMusic('krd'); note('before gesture: ok, rig=' + a.debug());
    const t0 = performance.now(); a.unlock(); await A.record(); const D = () => a.debug(); while (!D().music.deck) await wait(.02); note('first music scheduled after ' + (performance.now() - t0).toFixed(0) + ' ms, ctx ' + D().ctx.state + ' ' + D().ctx.sampleRate);
    let ex = .15, last = performance.now(), worst = 0, busy = 0, frames = 0, run = true; const base = D().ctx.currentTime, T = () => (D().ctx.currentTime - base).toFixed(2);
    (async () => { while (run) { await wait(.014); const n = performance.now(), dt = Math.min(.1, (n - last) / 1000); last = n; s.tick += Math.round(dt * 60); a.setIntensity(ex); a.update(dt, s, ex, c); const u = performance.now() - n; busy += u; frames++; worst = Math.max(worst, u); } })();
    const ev = (k, o = {}) => a.onEvent({ k, tick: s.tick, p: 0, q: -1, x: s.ball.x, y: .2, z: s.ball.z, v: .8, id: 0, ...o }, s, c);
    while (!D().complete) await wait(.1); note('track complete at ' + T() + ' s; ' + JSON.stringify({ renderMs: D().renderMs | 0, sfxMs: D().sfxMs | 0, bytes: D().bytes })); while (!D().sfxMs) await wait(.1); note('all sfx at ' + T() + '; ' + JSON.stringify(D().bytes));
    note(T() + ' low intensity'); await wait(6); ex = .55; note(T() + ' mid intensity'); for (const k of ['pass', 'touch', 'pass', 'skill', 'nutmeg', 'tackle', 'wall', 'bounce', 'shot', 'cage']) { ev(k, { x: 14, id: 0 }); await wait(.55); } ex = .85; note(T() + ' high'); await wait(4);
    note(T() + ' wind-up'); s.players[0].act = 7; await wait(.62); s.ball.superT = 60; s.ball.vx = 28; ev('super'); note(T() + ' launch'); for (let i = 0; i < 20; i++) { s.ball.x += .7; await wait(.03); } s.ball.superT = 0; s.players[0].act = 0; ev('net'); ev('goal', { p: 0 }); note(T() + ' goal, lands ' + (D().music.boostUntil - 9 - base).toFixed(2)); await wait(9);
    ex = .3; a.setMode('replay'); note(T() + ' replay'); await wait(3); a.setMode('paused'); note(T() + ' paused'); await wait(3); a.setMode('play'); note(T() + ' play'); await wait(2); s.golden = true; note(T() + ' golden'); await wait(9); s.phase = 4; ev('over', { id: 0 }); note(T() + ' over'); await wait(8);
    await D().ctx.suspend(); const f = D().ctx.currentTime; a.update(.016, s, .5, c); ev('pass'); await wait(.5); note('suspended: clock held ' + (D().ctx.currentTime === f)); a.unlock(); await wait(.6); note('after touch: ' + D().ctx.state); a.preview('bluff'); await wait(5); note('preview ' + D().track + ' late=' + D().late); a.preview(null); await wait(4); note('back to ' + D().track + ' late=' + D().late); a.stopMusic(); await wait(1.2);
    run = false; note(`main thread: ${(busy / frames).toFixed(3)} ms a frame, worst ${worst.toFixed(1)} ms over ${frames}`); return out;
  });
  console.log(log.join('\n')); fs.writeFileSync('shots/audio/live.wav', Buffer.from(await p.evaluate(() => globalThis.A.stop()), 'base64'));
};
