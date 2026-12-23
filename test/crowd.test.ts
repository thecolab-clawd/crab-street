import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from 'three';
import { loadPack } from '../client/chars/pack.ts';
import { build } from '../client/chars/assemble.ts';
import { createCrowd } from '../client/chars/crowd.ts';
import { ROSTER } from '../shared/content/roster.ts';
const real = globalThis.fetch; globalThis.fetch = (async () => new Response(fs.readFileSync('public/chars/pack.bin'))) as typeof fetch; await loadPack('pack'); globalThis.fetch = real;
test('the pack and everybody in the cast stay inside the budget', () => {
  assert.ok(fs.statSync('public/chars/pack.bin').size <= 6 * 1024 * 1024);
  for (const r of ROSTER) { const n = build(r.look).lods.map(g => g.index!.count / 3); assert.ok(n[0] <= 45000 && n[1] <= 14000 && n[2] <= 5000, `${r.id}: ${n.join(' / ')}`); }
});
test('a stand is one mesh, moves, and never holds a broken number', () => {
  const spots = Array.from({ length: 60 }, (_, i) => ({ x: (i % 20) * 0.58 - 6, y: 0.5 + Math.floor(i / 20) * 0.42, z: -10.2 - Math.floor(i / 20) * 0.62, yaw: 0, seated: true })), c = createCrowd(spots, { seed: 3 }), m = c.mesh as THREE.BatchedMesh; assert.ok(m.isBatchedMesh); assert.equal(m.children.length, 0);
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '' }; (m.material as THREE.Material).onBeforeCompile(s as never, null as never); const d = s.uniforms.uMove.value.image.data as unknown as Float32Array, was = d.slice(); let t = 0;
  for (const e of [0, 0.4, 1, 0]) for (let k = 0; k < 40; k++) { t += 1 / 30; c.update(1 / 30, t, e); (m as unknown as { onBeforeRender(...a: unknown[]): void }).onBeforeRender({}, null, new THREE.PerspectiveCamera(), m.geometry, m.material); assert.ok(d.every(Number.isFinite)); }
  assert.ok(d.some((v, i) => Math.abs(v - was[i]) > 0.05)); c.dispose();
});
test('spectators are lit from where they face: their surfaces point every way', () => {
  const c = createCrowd([{ x: 0, y: 0, z: 0, yaw: 0, seated: true }], { seed: 1 }), N = (c.mesh as THREE.BatchedMesh).geometry.attributes.normal; let up = 0, back = 0, side = 0, used = 0;
  for (let i = 0; i < N.count; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i); if (Math.hypot(x, y, z) < .5) continue; used++; if (y > .5) up++; if (z < -.5) back++; if (Math.abs(x) > .5) side++; }
  assert.ok(used > 1000 && up > used * .03 && back > used * .1 && side > used * .2, `${used} used, ${up} up, ${back} back, ${side} side`); c.dispose();
});
