import * as THREE from 'three';
import type { CourtId } from '../../shared/types.ts';
import type { Stage } from '../render/stage.ts';
import { createFloor } from '../render/floor.ts';
import { sf, uberSet } from '../render/uber.ts';
import { createSky } from '../render/sky.ts';
import { canvas } from '../render/util.ts';
import { createShell } from './pitch.ts';
import { keyLight, type Built } from './common.ts';
export function basic(id: CourtId, alt: boolean, stage: Stage): Built {
  const p = stage.preset, root = new THREE.Group(), atlas = canvas(1024, 256, (c, w, h) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 16; i++) { c.fillStyle = ['#c43', '#eed', '#277', '#224'][(i + r) % 4]; c.fillRect(i * w / 16, r * h / 4, w / 16, h / 4); } }), mats = uberSet(p.tex, p.aniso, atlas), sun = new THREE.Vector3(-.5, .9, -.4);
  const fl = createFloor({ kind: id === 'krd' ? 'concrete' : id === 'bluff' ? 'timber' : 'boards', rect: [-24, -14, 24, 14], tint: id === 'krd' ? '#59626e' : '#8c7a66', line: '#fff', paint: null, keep: .8, rough: .8, puddles: id === 'krd' ? .5 : 0, rain: alt ? 1 : 0, reflect: 1, lights: [] }, p);
  const steel = sf('steel', '#333a44', .5, .6), sh = createShell({ cap: sf('steel', '#ddd', .5), back: sf('blocks', '#999', .9), post: steel, rail: steel, goal: sf('steel', '#fff', .35), lights: [], mesh: { kind: id === 'krd' ? 'chain' : 'net', color: '#aab', alpha: .6, cell: .1, lit: '#889' }, net: { color: '#fff', cell: .12 }, mural: { v1: 1, rowH: .25 } }, mats, p);
  root.add(fl.mesh, sh.root, keyLight(sun, '#fff1dd', 3), new THREE.HemisphereLight('#9ab8ff', '#554433', 1), createSky({ zenith: '#16345c', mid: '#4a78a8', horizon: '#f0b890', ground: '#334', sun, sunColor: '#ffd9a0', sunI: 10, glow: '#ff9050', glowI: .5, cloud: .4, cloudLit: '#ffd8c0', cloudDark: '#667', stars: 0, aurora: 0 }));
  return { root, look: { exposure: 1, bloom: .6, fog: .004, sun, grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.05 } }, hints: { mirror: id === 'bluff' ? 0 : 1 }, spots: [], path: [[[-22, 9, 18], [0, 1, 0], 45], [[0, 6, 17], [0, 1, 0], 40], [[0, 8, 16], [0, .4, -.6], 37]], dispose() { fl.dispose(); sh.dispose(); mats.dispose(); } };
}
