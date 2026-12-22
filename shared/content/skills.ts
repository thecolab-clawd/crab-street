// Skill moves. The sim turns these into ball paths and beats; the animator keys off the id. Order is the wire format: append only.
export interface SkillDef {
  id: string; name: string; dur: number;      // ticks
  /** Which flick of the aim stick picks it, relative to facing. 'sprint' variants need SPRINT held, 'close' need CLOSE. 'auto' = triggered by context. */
  flick: 'f' | 'b' | 'l' | 'r' | 'none' | 'auto'; mod: '' | 'sprint' | 'close';
  heat: number; hard: number;                 // heat earned, 0..1 difficulty (scaled against the skill stat)
  mirror?: boolean;                           // performed on either side
  blurb: string;
}
export const SKILLS: SkillDef[] = [
  { id: 'stepover', name: 'Step-over', dur: 26, flick: 'none', mod: '', heat: 5, hard: .1, blurb: 'Feet over, ball stays. Sells the dummy.' },
  { id: 'rollL', name: 'Ball Roll', dur: 22, flick: 'l', mod: '', heat: 6, hard: .15, mirror: true, blurb: 'Drag it across your body with the sole.' },
  { id: 'rollR', name: 'Ball Roll', dur: 22, flick: 'r', mod: '', heat: 6, hard: .15, mirror: true, blurb: 'Drag it across your body with the sole.' },
  { id: 'dragback', name: 'Drag Back', dur: 28, flick: 'b', mod: '', heat: 6, hard: .15, blurb: 'Sole on top, pull it back, turn away.' },
  { id: 'panna', name: 'Panna', dur: 20, flick: 'f', mod: '', heat: 22, hard: .35, blurb: 'Poke it through their legs and collect it round the back.' },
  { id: 'elasticoL', name: 'Elastico', dur: 24, flick: 'l', mod: 'sprint', heat: 12, hard: .55, mirror: true, blurb: 'Out, then in, in one touch.' },
  { id: 'elasticoR', name: 'Elastico', dur: 24, flick: 'r', mod: 'sprint', heat: 12, hard: .55, mirror: true, blurb: 'Out, then in, in one touch.' },
  { id: 'rainbow', name: 'Rainbow Flick', dur: 40, flick: 'f', mod: 'sprint', heat: 20, hard: .7, blurb: 'Up the calf and over both heads.' },
  { id: 'roulette', name: 'Roulette', dur: 36, flick: 'b', mod: 'sprint', heat: 14, hard: .5, blurb: 'Full spin with a foot on the ball.' },
  { id: 'croquetaL', name: 'La Croqueta', dur: 18, flick: 'l', mod: 'close', heat: 9, hard: .35, mirror: true, blurb: 'Foot to foot, gone.' },
  { id: 'croquetaR', name: 'La Croqueta', dur: 18, flick: 'r', mod: 'close', heat: 9, hard: .35, mirror: true, blurb: 'Foot to foot, gone.' },
  { id: 'sombrero', name: 'Sombrero', dur: 34, flick: 'f', mod: 'close', heat: 18, hard: .6, blurb: 'Scoop it over the defender and run round.' },
  { id: 'hocus', name: 'Hocus Pocus', dur: 34, flick: 'b', mod: 'close', heat: 16, hard: .75, blurb: 'Behind the standing leg and away.' },
  { id: 'atw', name: 'Around the World', dur: 54, flick: 'none', mod: 'close', heat: 24, hard: .65, blurb: 'Stand still and show off. Risky, very rude.' },
  { id: 'heelflick', name: 'Heel Chop', dur: 20, flick: 'none', mod: 'sprint', heat: 9, hard: .3, blurb: 'Cut it back behind your own legs at speed.' },
  { id: 'fakeshot', name: 'Fake Shot', dur: 18, flick: 'auto', mod: '', heat: 7, hard: .2, blurb: 'Charge a shot, then press pass. They bite.' },
];
export const skillIndex = (id: string) => SKILLS.findIndex(s => s.id === id);
