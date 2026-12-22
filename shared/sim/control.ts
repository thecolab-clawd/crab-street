// Humans to bodies. Slots, switching, and making sure nothing held on one body fires on the next.
import { OUTFIELD, PITCH, TEAM_SIZE, attackDir, teamOf } from '../constants.ts';
import { Act, BTN, Phase } from '../types.ts';
import type { ControlState, ControllerDef, MatchState, PlayerInput, PlayerState } from '../types.ts';
import { angDiff, atan2, clamp, hyp, quant } from './math.ts';
import { emit, type Ctx } from './state.ts';
import { committed } from './strike.ts';
import { CTRL } from './tune.ts';

const CARRY = BTN.SPRINT | BTN.CLOSE;
const defOf = (x: Ctx, slot: number): ControllerDef | undefined => x.c.controllers.find(d => d.slot === slot);
const taken = (s: MatchState, j: number) => s.controls.some(k => k.body === j);

/** Hand this tick's inputs to the bodies. Undefined means: same as last tick. */
export function route(x: Ctx, human: (PlayerInput | undefined)[], bots: (PlayerInput | undefined)[]): void {
  const { s } = x;
  for (let i = 0; i < s.players.length; i++) if (s.players[i].slot < 0 && bots[i]) put(s.players[i], bots[i]!, bots[i]!.buttons);
  for (const k of s.controls) {
    const n = human[k.slot], p = s.players[k.body], raw = n ? n.buttons : k.prevButtons;
    k.mute &= raw; const btn = raw & ~k.mute; if (n) put(p, n, btn); else p.input.buttons = btn;
    if (k.coast > 0 && n) {                                  // the stick still means the last body: do not run this one the wrong way on its account
      const v = hyp(p.vx, p.vz); if (Math.abs(n.mx - k.hx) + Math.abs(n.mz - k.hz) > .4 || btn & ~CARRY || v < 1) k.coast = 0; else { k.coast--; p.input.mx = quant(p.vx / v); p.input.mz = quant(p.vz / v); }
    }
    const pressed = raw & ~k.prevButtons; k.prevButtons = raw; if (k.hold > 0) k.hold--; if (k.age < 600) k.age++;
    const d = defOf(x, k.slot); if (d?.scope !== 'team') { k.next = -1; continue; }
    if (pressed & BTN.TACKLE) k.hold = Math.max(k.hold, CTRL.tackleHold);
    if (pressed & BTN.SWITCH && s.phase !== Phase.Over) { const j = candidate(x, k, true); if (j >= 0) { const seen = k.age < CTRL.cycle ? k.seen | (1 << k.body) : 1 << k.body; move(x, k, j); k.seen = seen; k.hold = CTRL.manualHold; } }
  }
}
function put(p: PlayerState, n: PlayerInput, btn: number): void { const o = p.input; o.mx = n.mx; o.mz = n.mz; o.ax = n.ax; o.az = n.az; o.buttons = btn; }

/** Give the controller another body. The old one keeps running; the new one ignores every held action until it is pressed afresh. */
function move(x: Ctx, k: ControlState, j: number, coast = 0): void {
  const n = x.s.players[k.body].input; k.coast = coast; k.hx = quant(n.mx); k.hz = quant(n.mz);
  const { s } = x, a = s.players[k.body], b = s.players[j], held = k.prevButtons;
  a.slot = -1; a.charge = isStriking(a) ? a.charge : 0; a.chargeBtn = 0; if (!committed(a)) { a.buf = 0; a.bufT = 0; } a.input.buttons &= CARRY;
  b.slot = k.slot; if (!isStriking(b)) b.charge = 0; b.chargeBtn = 0; if (!committed(b)) { b.buf = 0; b.bufT = 0; }
  k.mute = held & ~CARRY; b.input.mx = a.input.mx; b.input.mz = a.input.mz; b.input.ax = a.input.ax; b.input.az = a.input.az; b.input.buttons = held & CARRY; b.prevButtons = held & CARRY;
  emit(x, 'swap', j, k.body, 0, k.slot, b); k.body = j; k.age = 0; k.seen = 0; k.want = 0;
}
const isStriking = (p: PlayerState) => p.act >= Act.Pass && p.act <= Act.Bicycle && !p.hit;

/** How useful each free team-mate would be to take over. Lower is better. */
function worth(x: Ctx, j: number, team: number): number {
  const s = x.s, p = s.players[j], b = s.ball, own = -attackDir(team) * PITCH.halfL, atk = b.owner >= 0 && teamOf(b.owner) === team, bx = clamp(b.x + b.vx * .35, -PITCH.halfL, PITCH.halfL), bz = clamp(b.z + b.vz * .35, -PITCH.halfW, PITCH.halfW);
  let v = hyp(p.x - bx, p.z - bz);
  if (!atk) { v += Math.max(0, (Math.abs(p.x - own) - Math.abs(bx - own)) * .9); }        // the wrong side of the ball is a long way away
  if (p.act === Act.Fall || p.act === Act.GetUp || p.act === Act.Stumble) v += 4;
  return b.target === j && b.owner < 0 ? v - 6 : v;
}
function candidate(x: Ctx, k: ControlState, aim: boolean): number {
  const { s } = x, team = teamOf(k.body), p = s.players[k.body], n = p.input, m = hyp(n.mx, n.mz), ball = s.ball.owner; if (ball === k.body) return -1;   // on the ball you pass, you don't leave it
  const dir = aim && hyp(n.ax, n.az) > .4 ? atan2(n.az, n.ax) : null, cycling = k.age < CTRL.cycle ? k.seen : 0; let best = -1, bv = 1e9;
  for (let j = team * TEAM_SIZE; j < (team + 1) * TEAM_SIZE; j++) {
    if (j === k.body || taken(s, j)) continue; const q = s.players[j];
    const v = dir !== null ? Math.abs(angDiff(dir, atan2(q.z - p.z, q.x - p.x))) * 10 + hyp(q.x - p.x, q.z - p.z) * .1 : worth(x, j, team) + (cycling & (1 << j) ? 100 : 0) + (aim || m < .3 ? 0 : 1.6 * (1 - (n.mx * (s.ball.x - q.x) + n.mz * (s.ball.z - q.z)) / (m * (hyp(s.ball.x - q.x, s.ball.z - q.z) || 1))));   // unasked, prefer someone the stick is already right for
    if (v < bv) { bv = v; best = j; }
  }
  return best;
}

/** After the tick has played out: follow the ball, or the danger. */
export function autoSwitch(x: Ctx): void {
  const { s } = x, b = s.ball;
  if (s.phase === Phase.Play || s.phase === Phase.Kickoff) {
    const f = b.owner >= 0 ? b.owner : b.target;
    if (f >= 0 && f < OUTFIELD && !taken(s, f)) {
      // the passer goes with the pass; otherwise whoever is nearest and free to leave
      let who: ControlState | null = null, bd = 1e9;
      for (const k of s.controls) {
        const d = defOf(x, k.slot); if (!d || d.scope !== 'team' || d.team !== teamOf(f) || d.autoSwitch === 'off' || k.hold > 0 || b.owner === k.body) continue;
        const p = s.players[k.body]; if (p.act === Act.Tackle || p.act === Act.Slide || p.act === Act.Shove) continue;
        const v = k.body === b.last && b.owner < 0 ? -1 : hyp(p.x - s.players[f].x, p.z - s.players[f].z); if (v < bd) { bd = v; who = k; }
      }
      if (who) { move(x, who, f, who.body === b.last && b.owner < 0 ? 0 : CTRL.coast); who.hold = 0; }   // your own pass is no surprise
    }
    for (const k of s.controls) {
      const d = defOf(x, k.slot); if (!d || d.scope !== 'team' || d.autoSwitch !== 'full' || k.hold > 0) { k.want = 0; continue; } const team = teamOf(k.body), p = s.players[k.body];
      const theirs = b.owner >= 0 ? teamOf(b.owner) !== team : b.target < 0 || teamOf(b.target) !== team; if (!theirs || p.act === Act.Tackle || p.act === Act.Slide || p.act === Act.Shove) { k.want = 0; continue; }
      const mine = worth(x, k.body, team); if (mine < CTRL.defFar || p.input.buttons & BTN.TACKLE) { k.want = 0; continue; }
      // co-op: if your partner is already the better placed of you, it is his; keep the man you have
      if (s.controls.some(q => q !== k && teamOf(q.body) === team && worth(x, q.body, team) < Math.max(CTRL.defFar, mine - 1))) { k.want = 0; continue; }
      const j = candidate(x, k, false), gain = j >= 0 ? mine - worth(x, j, team) : 0; if (gain < CTRL.defMargin) { k.want = 0; continue; }
      // someone else is better placed; that has to stay true for a moment, and for longer while you are visibly on your way
      const n = p.input, bx = b.x - p.x, bz = b.z - p.z, busy = (n.mx * bx + n.mz * bz) / (hyp(bx, bz) || 1) > .55; if (++k.want < (gain > 9 ? CTRL.wantLost : busy ? CTRL.wantBusy : CTRL.want)) continue;
      move(x, k, j, CTRL.coast); k.hold = CTRL.autoHold;
    }
  }
  for (const k of s.controls) { const d = defOf(x, k.slot); k.next = d?.scope === 'team' ? candidate(x, k, true) : -1; }
}
