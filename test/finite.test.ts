import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import * as THREE from 'three';
import { finiteAO } from '../client/render/finite.ts';
test('every material ends in the guard against broken numbers, once', () => { assert.equal(THREE.ShaderChunk.colorspace_fragment.split('floatBitsToUint').length, 2); });
test('the occlusion shaders still have the lines the guard rewrites', () => {
  const src = fs.readFileSync('node_modules/n8ao/dist/N8AO.js', 'utf8'); assert.ok(src.includes('return normalize(cross(dpdx, dpdy));')); for (const k of ['effectShaderQuad', 'poissonBlurQuad', 'effectCompositerQuad']) assert.ok(src.includes('this.' + k), k);
  const m = () => ({ material: new THREE.ShaderMaterial({ fragmentShader: 'vec3 n(){ return normalize(cross(dpdx, dpdy)); } void main(){ gl_FragColor=vec4(1.); }' }) }), p = { effectShaderQuad: m(), poissonBlurQuad: m(), effectCompositerQuad: m() };
  assert.equal(finiteAO(p), 3); assert.equal(finiteAO(p), 0); assert.ok(!p.effectShaderQuad.material.fragmentShader.includes('return normalize(cross(dpdx, dpdy))'));
});
test('no shader writes a colour without passing through the guard', () => {
  const bad: string[] = [], walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.ts') && !p.endsWith('finite.ts')) { const s = fs.readFileSync(p, 'utf8'); if (s.includes('gl_FragColor') && !/colorspace_fragment|OUT_GLSL|opaque_fragment|FINITE/.test(s)) bad.push(p); } } }; walk('client'); assert.deepEqual(bad, []);
});
test('no shader raises something that may be negative to a power', () => {
  // GLSL leaves pow(x<0, y) undefined; some drivers say NaN, which used to show as dark patches.
  const bad: string[] = [], walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.ts')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/(?<![.\w])pow\(\s*\((?!.*?(?:max|abs|clamp|saturate))[^()]* - [^()]*\)[^,]{0,12}, *2\.? *\)/g)) bad.push(p + ': ' + m[0]); } }; walk('client'); assert.deepEqual(bad, []);
});
