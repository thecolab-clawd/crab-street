// Dev only: puts one body through one act using the real simulation, for the contact sheets.
import { createMatch, emptyInput, step } from '../../shared/sim/index.ts';
import { SKILLS } from '../../shared/content/skills.ts';
import { Act, BTN, Phase, type MatchConfig, type MatchState, type PlayerInput } from '../../shared/types.ts';
import { ROSTER } from '../../shared/content/roster.ts';
import { DAVE_LOOK } from '../../shared/content/roster.ts';

const kit = { primary: '#1c6fb5', secondary: '#f3efe4', accent: '#f4c22b', pattern: 'plain' as const, crest: 0 };
function match(): { s: MatchState; c: MatchConfig } {
  const e = (i: number) => ({ name: 'x', stats: { pace: 65, shot: 65, pass: 65, skill: 99, tackle: 65, body: 66 }, look: i < 6 ? ROSTER[i].look : DAVE_LOOK, superId: 'comet', celebration: 'fistpump', ...(i >= 6 ? { keeper: 'dave' as const } : {}) });
  const c = { id: 'v', seed: 7, mode: 'timed', target: 0, seconds: 900, court: 'krd', ball: 'classic', difficulty: 'street', powerups: false, time: 'default', teams: [{ name: 'A', short: 'A', kit }, { name: 'B', short: 'B', kit }], lineup: Array.from({ length: 8 }, (_, i) => e(i)), controllers: [], introTicks: 0 } as MatchConfig, s = createMatch(c);
  s.phase = Phase.Play; s.phaseT = 0; s.players.forEach((p, i) => { p.x = i < 6 ? -13 + i : p.x; p.z = 7.5; }); return { s, c };
}
export interface Scenario { state: MatchState; body: number; yaw: number; step(k: number): void }
const ACTS: Record<string, [Act, number]> = { stumble: [Act.Stumble, 24], shove: [Act.Shove, 16], celebrate: [Act.Celebrate, 0], dejected: [Act.Dejected, 0], wallrun: [Act.WallRun, 40] };
export function scenario(name: string): Scenario {
  const { s, c } = match(), inputs: PlayerInput[] = Array.from({ length: 8 }, emptyInput), [base, arg] = name.split('+'), keeper = base.startsWith('k-'), body = keeper ? 6 : 0, p = s.players[body], b = s.ball, me = inputs[body];
  s.players.forEach((q, i) => { if (i !== body) { q.x = 13.5; q.z = i - 3; } }); Object.assign(p, { x: keeper ? -13.6 : -4, z: 0, face: 0 }); const own = (on: boolean) => { b.owner = on ? body : -1; b.last = body; b.x = p.x + (on ? 0.45 : 6); b.z = 0; b.y = 0.13; b.vx = b.vy = b.vz = 0; };
  let run: (k: number) => void = () => {}; const go = (v: number, z = 0, btn = 0) => { me.mx = v; me.mz = z; me.buttons = btn; }; own(false);
  const skill = SKILLS.findIndex(q => q.id === base);
  if (skill >= 0) { const d = SKILLS[skill]; own(true); run = k => { go(d.id === 'atw' || d.id === 'dragback' ? 0 : 0.7); if (k === 20) { me.buttons = BTN.SKILL | (d.mod === 'sprint' ? BTN.SPRINT : d.mod === 'close' ? BTN.CLOSE : 0); me.ax = d.flick === 'f' ? 1 : d.flick === 'b' ? -1 : 0; me.az = d.flick === 'r' ? 1 : d.flick === 'l' ? -1 : 0; if (d.flick === 'auto') { p.act = Act.Skill; p.skill = skill; p.actT = 0; p.actDur = d.dur; p.actA = p.face; p.foot = 1; me.buttons = 0; } } else me.ax = me.az = 0; }; }
  else switch (base) {
    case 'idle': break;
    case 'jog': run = () => go(1); break; case 'walk': run = () => go(0.3); break; case 'sprint': run = () => go(1, 0, BTN.SPRINT); break;
    case 'turn': run = k => (k < 40 ? go(1, 0, BTN.SPRINT) : go(0, 1, BTN.SPRINT)); break; case 'stop': run = k => (k < 40 ? go(1, 0, BTN.SPRINT) : go(0)); break;
    case 'jockey': b.x = p.x + 3; run = k => { b.x = p.x + 2.5; b.z = p.z; go(k < 45 ? 0 : -1, k < 45 ? 1 : 0, BTN.CLOSE); }; break;
    case 'dribble': own(true); run = () => go(1); break; case 'fastdribble': own(true); run = () => go(1, 0, BTN.SPRINT); break; case 'close': own(true); run = k => go(1, Math.sin(k * 0.1), BTN.CLOSE); break;
    case 'pass': own(true); run = k => go(0.8, 0, k > 14 && k < 20 ? BTN.PASS : 0); break; case 'lob': own(true); run = k => go(0.8, 0, k > 8 && k < 20 ? BTN.LOB : 0); break;
    case 'shoot': own(true); run = k => go(arg ? 0 : 0.8, 0, k > 2 && k < 20 ? BTN.SHOOT : 0); break;
    case 'send': own(true); s.heat[0] = 100; run = k => { go(0, 0, k === 20 ? BTN.SUPER : 0); }; break;
    case 'tackle': b.x = p.x + 5; run = k => go(1, 0, k === 20 ? BTN.TACKLE : 0); break; case 'slide': run = k => go(1, 0, BTN.SPRINT | (k === 20 ? BTN.TACKLE : 0)); break;
    case 'fall': run = k => { go(1); if (k === 20) { Object.assign(p, { act: Act.Fall, actT: 0, actDur: 46, vy: 2, vx: arg ? -3 : 5 }); } }; break;
    case 'trap': run = k => { go(0); if (k === 6) { b.x = p.x + 4; b.vx = -12; b.vz = 0.4; } }; break;
    case 'volley': case 'header': case 'bicycle': case 'halfvolley': { // a real cross, a real button, and whatever the sim makes of it
      const back = base === 'bicycle', y = { volley: 0.75, header: 1.95, bicycle: 1.55, halfvolley: 0.32 }[base]!, d = back ? -1 : 1, T = 26 / 60; if (back) p.face = Math.PI;
      run = k => { go(0, 0, k > 20 && k < 34 ? BTN.SHOOT : 0); if (back && k < 40) p.face = Math.PI; if (k !== 18) return; b.x = p.x + d * 5; b.z = -1.2; b.y = 1.1; b.vx = (p.x + d * 0.38 - b.x) / T; b.vz = (0.12 - b.z) / T; b.vy = (y - b.y) / T + 7.5 * T; b.owner = -1; b.target = body; b.kind = 1; b.last = 1; }; break;
    }
    case 'k-ready': run = k => { b.x = p.x + 7; b.z = Math.sin(k * 0.05) * 4; b.vx = 0; }; break;
    case 'k-diveL': case 'k-diveR': case 'k-jump': run = k => { if (k !== 20) return; const j = base === 'k-jump', q = base === 'k-diveR' ? 1 : -1; Object.assign(p, { act: j ? Act.KeeperJump : q > 0 ? Act.KeeperDiveR : Act.KeeperDiveL, actT: 0, actDur: j ? 26 : 44, actA: 0.8, vz: j ? 0 : q * 5.2, vy: j ? 4.4 : arg ? 1.5 : 3.4 }); }; break;
    case 'k-catch': run = k => { if (k === 20) { b.owner = 6; b.x = p.x + 0.6; b.z = 0; b.y = 1; Object.assign(s.players[1], { x: -6, z: 2 }); } }; break;
    case 'k-tea': run = k => { if (k === 10) { p.act = Act.KeeperTea; p.actT = 0; p.actDur = 900; p.fx = 0; p.fxT = 900; } }; break;
    default: { const a = ACTS[base]; if (!a) throw new Error('no scenario ' + base); run = k => { if (k < 20) go(arg ? 0 : 0.7); if (k !== 20) return; if (a[0] !== Act.WallRun) me.mx = 0; Object.assign(p, { act: a[0], actT: 0, actDur: a[1], foot: 1 }); if (a[0] === Act.Stumble) p.actA = p.face + 2; }; }
  }
  return { state: s, body, yaw: 0, step(k) { run(k); const it = keeper && base === 'k-tea' ? { act: p.act, actT: p.actT } : null; step(s, c, [], inputs); if (it && it.act === Act.KeeperTea && p.act !== Act.KeeperTea) { p.act = Act.KeeperTea; p.actT = it.actT + 1; } } };
}
