// Long soak: node soak.mjs [matches=200] [first seed]. Every tick is checked for NaN, escapes, shared bodies and matches that never end.
import { Phase, type Difficulty, type ModeId } from '../../shared/types.ts'; import { cloneState } from '../../shared/sim/index.ts'; import type { HumanOpts } from '../../shared/setup.ts';
import { rig, sane, tick } from './simkit.ts'; import { person, play } from './simhuman.ts';
const n = +(process.argv[2] ?? 200), first = +(process.argv[3] ?? 1), modes: ModeId[] = ['first5', 'timed', 'panna', 'golden'], lv: Difficulty[] = ['kickabout', 'street', 'legend', 'nightmare'], casts: HumanOpts[][] = [[], [{}], [{}, { team: 1 }], [{}, {}], [{ scope: 'player', body: 2 }]];
let bad = 0, ticks = 0, still = 0, longest = 0, hold = 0; for (let m = 0; m < n; m++) {
  const seed = first + m, r = rig({ seed, mode: modes[m % 4], difficulty: lv[(m >> 2) % 4], humans: casts[m % 5] }), H = casts[m % 5].map((_, k) => person(k, .5)); let t = 0, dead = 0, gk = 0, bx = 0, bz = 0;
  for (; t < 60 * 1800 && r.s.phase !== Phase.Over; t++) {
    tick(r, H.map(h => play(h, r.s, () => cloneState(r.s)))); const e = sane(r.s), b = r.s.ball; if (e) { console.log(`seed ${seed} tick ${t}: ${e}`); bad++; break; }
    if (new Set(r.s.controls.map(k => k.body)).size !== r.s.controls.length) { console.log('shared body', seed, t); bad++; break; }
    if (r.s.phase === Phase.Play) { if (Math.hypot(b.x - bx, b.z - bz) > 1.5) { bx = b.x; bz = b.z; dead = 0; } else if (++dead > still) still = dead; gk = b.owner >= 6 ? gk + 1 : 0; hold = Math.max(hold, gk); }
  }
  ticks += t; longest = Math.max(longest, r.s.clock); if (r.s.phase !== Phase.Over) { console.log(`seed ${seed} never ended`, r.s.score); bad++; }
}
console.log(`${n} matches, ${bad} bad, longest ${(longest / 3600).toFixed(1)} min, ball in one spot at most ${(still / 60).toFixed(1)} s, keeper held it at most ${(hold / 60).toFixed(1)} s`);
