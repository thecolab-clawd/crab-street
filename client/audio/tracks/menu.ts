// "Dave's Fault": E dorian funk breakbeat. The brass asks, the clav answers.
import { SCALES, Song } from '../synth/song.ts';
import { clap, conga, crash, hat, impact, kick, revCrash, ride, riser, shaker, snare, tamb } from '../synth/drums.ts';
import { brass, clav, drawbar, funkBass, rhodes, synthLead } from './patches.ts';
export function menu(): Song {
  const s = new Song({ id: 'menu', bpm: 112, key: 'e', scale: SCALES.dorian, seed: 11, swing: 0.13, bars: 60, loopBar: 4, hookBar: 12, rev: [1.4, 0.9, 0.42], echo: [3, 0.38, 0.28] });
  s.drum('kick', kick({ f: 50, top: 210, d: 0.13, click: 0.5, drive: 2 })).drum('snare', snare({ f: 205, d: 0.1, bright: 4800, drive: 2, room: 0.26 }), 4).drum('ghost', snare({ f: 215, d: 0.05, bright: 4200, tone: 0.4 }), 4).drum('clap', clap({}), 3)
    .drum('hat', hat({ d: 0.028 }), 5).drum('open', hat({ d: 0.16, f: 7000 }), 3).drum('ride', ride(0.24), 3).drum('crash', crash(0.8), 2).drum('tamb', tamb(0.06), 4).drum('shk', shaker(), 4).drum('hi', conga(330, 1), 3).drum('lo', conga(215), 3).drum('mid', conga(270), 3)
    .drum('riser', riser(4.2), 1).drum('rev', revCrash(1.05), 1).drum('boom', impact(41), 1);
  s.strip('kick', { stem: 0, role: 'drum', lvl: -21, loose: 1.5, rev: 0.02 }).strip('snare', { stem: 0, role: 'drum', lvl: -22, push: 4, loose: 3, rev: 0.13, comp: 0.35 })
    .strip('hats', { stem: 1, role: 'drum', lvl: -33, pan: 0.18, push: -2, loose: 3.5, rev: 0.04 }).strip('perc', { stem: 2, role: 'drum', lvl: -32.5, pan: -0.3, loose: 6, rev: 0.12 }).strip('cym', { stem: 2, role: 'fx', lvl: -31, rev: 0.15 }).strip('fx', { stem: 2, role: 'fx', lvl: -30, rev: 0.2 })
    .strip('bass', { stem: 0, role: 'bass', inst: funkBass(), lvl: -21.5, duck: 3.5, hp: 34, push: 3, loose: 3, drive: 1.5, eq: [['pk', 280, -3, 1], ['pk', 900, 2.5, 0.9]] })
    .strip('clav', { stem: 1, role: 'chord', inst: clav(), lvl: -26, hp: 260, pan: -0.28, loose: 4, rev: 0.07, drive: 1.6, eq: [['pk', 1900, 2, 0.8], ['pk', 350, -3, 1]], chorus: [0.7, 0.25], duck: 1.5 })
    .strip('organ', { stem: 1, role: 'chord', inst: drawbar(), lvl: -29, hp: 230, pan: 0.25, rev: 0.15, chorus: [5.8, 0.5], duck: 3, eq: [['pk', 400, -3, 0.9]] })
    .strip('keys', { stem: 1, role: 'chord', inst: rhodes(), lvl: -24, hp: 160, rev: 0.22, del: 0.08, chorus: [0.6, 0.35], duck: 2.5, loose: 6, push: 5, eq: [['pk', 320, -3, 0.9]] })
    .strip('hook', { stem: 2, role: 'lead', inst: brass({ add: -12, addLvl: 0.55, det: 13 }), lvl: -21.5, hp: 190, rev: 0.17, del: 0.05, drive: 1.35, loose: 5, push: 4, eq: [['pk', 1300, 2.5, 0.9], ['pk', 380, -2.5, 1], ['pk', 3300, -2, 1.2]] })
    .strip('stabs', { stem: 2, role: 'chord', inst: brass({ s: 0.5, fc: 800 }), lvl: -24.5, hp: 250, rev: 0.2, loose: 6, push: 3, drive: 1.2, eq: [['pk', 420, -3, 1]] })
    .strip('lead', { stem: 2, role: 'lead', inst: synthLead({ wave: 'pulse', pw: 0.3, fc: 900, res: 1.6 }), lvl: -25, hp: 250, pan: 0.2, rev: 0.16, del: 0.22, loose: 6 });
  const V = 'Em7 | A7 | Em7 | A7', H = 'Em7 | G7 | A7 | C7 B7#9', D = 'Cmaj9 | Bm7 | Am9 | B7#9';
  s.section('intro', 0, 4).section('verse', 4, 8).section('hook', 12, 8).section('verse2', 20, 8).section('hook2', 28, 8).section('breakdown', 36, 8).section('build', 44, 4).section('hook3', 48, 12);
  s.harmony(0, 'Em7', 4).harmony(4, V, 2).harmony(12, H, 2).harmony(20, V, 2).harmony(28, H, 2).harmony(36, D, 2).harmony(44, 'Am9 | Bm7 | C7 | B7#9').harmony(48, H, 3);
  const K1 = 'X.x.......X..x..|X.x....x..X.....', K2 = 'X.x....x..X..x..|X..x...x..X...x.', S1 = '....X..g.g..X..g|....X..g.gg.X.g.';
  for (const [b, n, k] of [[0, 2, 'X.x.......X..x..|X.x....x..X.X.X.'], [2, 2, K1], [4, 8, K1], [12, 8, K2], [20, 8, K1], [28, 8, K2], [48, 12, K2]] as const) {
    s.beat('kick', 'kick', b, n, k).beat('snare', 'snare', b, n, S1.replace(/g/g, '.')).beat('snare', 'ghost', b, n, S1.replace(/X/g, '.'), { vel: 1.3 });
    s.beat('hats', 'hat', b, n, 'x.o.x.o.x.o.x.og', { choke: 'h' }).beat('hats', 'open', b, n, '................|..............x.', { choke: 'h' });
  }
  s.hit('fx', 'boom', 0, 0.9).hit('cym', 'crash', 32, 0.9);
  for (const b of [12, 28, 48, 56]) s.hit('cym', 'crash', b * 16, 1).hit('fx', 'rev', b * 16 - 8, 0.7);
  for (const b of [12, 28, 48]) s.beat('perc', 'tamb', b, b === 48 ? 12 : 8, '..x...x...x...x.').beat('snare', 'clap', b, b === 48 ? 12 : 8, '....x.......x...', { vel: 0.75 });
  s.beat('perc', 'lo', 20, 28, '......x.......xo').beat('perc', 'mid', 20, 28, '...o........o...').beat('perc', 'hi', 20, 28, '..x.......x.....|..x....o..x..o..').beat('perc', 'shk', 4, 32, 'o.x.o.x.o.x.o.x.').beat('cym', 'ride', 48, 12, 'x...x.o.x...x.o.');
  // Fills: the last bar of each phrase drops the kick and lets the snare talk.
  for (const b of [11, 27, 35]) s.cut(['kick', 'snare'], b + 0.5, b + 1).beat('snare', 'snare', b, 1, '........X.xX.xXX', { vel: 0.92 }).beat('kick', 'kick', b, 1, '........X..x....');
  const B1 = '1:3 r:1 1:1\' 8:1 r:1 b7:1 r:2 5:2 b7:2 1:2', B2 = '1:2 r:1 8:1 r:2 5:1 b7:1 1:2\' r:1 1:1 3:2 >:2';
  s.bass('bass', 0, 4, '1:3 r:5 1:1 8:1 r:2 b7:2 5:2').comp('clav', 0, 4, '..x..x.x..x.x...', { lo: 62, hi: 82, max: 3, vel: 0.7 }).bass('bass', 4, 8, B1 + ' ' + B2).bass('bass', 20, 8, '1:2! 8:1\' r:1 b7:2 5:1 r:1 1:2 r:2 b7:1 8:1 >:2 ' + B2);
  for (const [b, n] of [[12, 8], [28, 8], [48, 12]]) s.bass('bass', b, n, '1:3! r:1 1:1\' 1:1 8:2 r:2 5:2 b7:2 >:2');
  s.bass('bass', 36, 8, '1:10 r:2 5:2 1:2', { vel: 0.75 }).bass('bass', 44, 4, "1:2' 1:2' 1:2' 1:2' 1:2' 1:2' 5:2' >:2'");
  const C1 = "..x..x.x..x.x...|..x..x.x...xx.x.";
  s.comp('clav', 4, 8, C1, { lo: 62, hi: 82, max: 3 }).comp('clav', 12, 8, 'x..x..x...x..x..', { lo: 62, hi: 82, max: 3, vel: 0.7 }).comp('clav', 20, 8, '..xx.x.x..x.xx.x|x..x.x.x..xx.x.x', { lo: 64, hi: 84, max: 3 }).comp('clav', 28, 8, 'x..x..x...x..x..', { lo: 62, hi: 82, max: 3, vel: 0.7 }).comp('clav', 48, 12, 'x..x.xx...xx.x.x', { lo: 62, hi: 82, max: 3, vel: 0.75 });
  s.comp('organ', 12, 8, 'x-------x-------', { lo: 57, hi: 77 }).comp('organ', 20, 8, 'x-----------x-x-', { lo: 57, hi: 77, vel: 0.7 }).comp('organ', 28, 8, 'x-------x-------', { lo: 57, hi: 77 }).comp('organ', 44, 16, 'x-------x-------', { lo: 57, hi: 79 });
  s.comp('keys', 36, 8, 'x-----x---------|..x---x-----x-x-', { lo: 57, hi: 77, roll: 9 });
  const HK = "e4:2! r:1 g4:1 r:1 a4:2 b4:1 r:2 d5:2! b4:2' r:2 | r:2 b4:1' b4:1' d5:2 b4:2 a4:1 g4:2 a4:1 g4:2' r:2 | e4:2! r:1 g4:1 r:1 a4:2 c#5:1 r:2 e5:3! d5:1? c#5:2 | r:2 c5:2! bb4:2 g4:2 b4:4! r:4";
  const HK2 = "e4:2! r:1 g4:1 r:1 a4:2 b4:1 r:2 d5:2! b4:2' r:2 | r:2 b4:1' b4:1' d5:2 b4:2 a4:1 g4:2 a4:1 g4:2' r:2 | e4:2! r:1 g4:1 r:1 a4:2 c#5:1 r:2 g5:3! e5:1 c#5:2 | e5:2! c5:2 bb4:2 g4:2 b4:2! d#5:2 f#5:4!";
  s.mel('hook', 12, HK).mel('hook', 16, HK2).mel('hook', 28, HK).mel('hook', 32, HK2).mel('hook', 48, HK).mel('hook', 52, HK).mel('hook', 56, HK2);
  const ST = '..........x.....|x.......x.....x.|..........x.....|x-......x---....'; for (const [b, n] of [[12, 8], [28, 8], [48, 12]]) s.comp('stabs', b, n, ST, { lo: 62, hi: 82 });
  s.comp('stabs', 0, 2, 'X-..............|......x.x-......', { lo: 62, hi: 82 }).comp('stabs', 2, 2, 'x.x.............|..........x.x.X-', { lo: 62, hi: 82 }).comp('stabs', 4, 8, '................|..............x-|................|......x.x.......', { lo: 62, hi: 82, vel: 0.7 }).comp('stabs', 44, 4, 'x--.x--.x--.x--.', { lo: 62, hi: 84, vel: 0.75 });
  s.mel('lead', 20, "r:16 | r:4 e5:1 g5:1 a5:2 g5:1 e5:1 c#5:2 r:4 | r:16 | r:2 a5:2 g5:1 e5:1 g5:2~ e5:2 c#5:2 a4:4 | r:16 | r:4 e5:1 g5:1 a5:2 b5:2 a5:2 g5:1 e5:1 r:2 | r:16 | e5:2 g5:2 a5:2 c#6:2 e6:4 r:4", { vel: 0.75 });
  s.mel('lead', 32, "b5:12 a5:4 | b5:12 r:4 | c#6:8 a5:8 | c6:8 b5:8", { vel: 0.6 }).mel('lead', 52, "b5:12 a5:4 | b5:12 r:4 | c#6:8 a5:8 | c6:8 b5:8 | e6:12 d6:4 | d6:12 b5:4 | c#6:8 e6:8 | e6:8 d#6:8", { vel: 0.6 });
  s.mel('lead', 36, "r:4 e5:3 g5:1 b5:4 a5:2 g5:2 | f#5:6 d5:2 r:8 | r:4 c5:3 e5:1 g5:4 e5:2 c5:2 | d#5:4 f#5:4 a5:4 r:4 | r:4 e5:3 g5:1 b5:4 d6:2 b5:2 | a5:6 f#5:2 r:8 | r:4 g5:3 e5:1 c5:4 e5:2 g5:2 | f#5:4 d#5:4 b4:4 r:4", { vel: 0.62 });
  s.beat('hats', 'hat', 36, 8, '....x.......x...', { vel: 0.7 }).beat('snare', 'clap', 38, 6, '....o.......o...').beat('kick', 'kick', 40, 4, 'x.........x.....', { vel: 0.8 });
  s.beat('kick', 'kick', 44, 3, 'x...x...x...x...').beat('snare', 'snare', 44, 3, '....x.......x...|....x.....x.x.x.|x.x.x.x.x.x.x.x.', { vel: 0.75 }).beat('snare', 'snare', 47, 1, 'xxxxxxxx........', { vel: 0.8 }).hit('fx', 'riser', 45 * 16 + 8, 0.9).auto('organ', 'lp', 44, 48, 500, 9000).auto('keys', 'lp', 36, 40, 1100, 6000).auto('stabs', 'lp', 44, 48, 700, 9000);
  s.stingBars = 3; s.harmony(60, 'Em7 | G7 | A7').mel('hook', 60, "e5:2! e5:1' g5:1' b5:4! a5:2 b5:2 d6:4! | b5:6! r:10 | r:16").comp('stabs', 60, 2, 'X..xx---x.x.X---|X-----..........', { lo: 64, hi: 84 }).hit('fx', 'boom', 960, 1).hit('cym', 'crash', 960, 1).hit('cym', 'crash', 976, 0.8);
  return s;
}
