// See animstrip.mjs. A small z-buffer painter over the skinned mesh: flat colours, one lamp, a true shadow on the floor.
import fs from 'node:fs'; import zlib from 'node:zlib'; import * as THREE from 'three';
// @ts-ignore the tree under test is chosen when this is bundled
import { loadPack } from '@tree/client/chars/pack.ts'; // @ts-ignore
import { Character } from '@tree/client/chars/character.ts'; // @ts-ignore
import { scenario } from '@tree/client/chars/viewsim.ts'; // @ts-ignore
import { MAT } from '@tree/client/chars/rig.ts'; // @ts-ignore
import { PK } from '@tree/client/chars/pose.ts'; // @ts-ignore
import { ROSTER, DAVE_LOOK } from '@tree/shared/content/roster.ts';

const [, , src, file, ...argv] = process.argv, opt = (k: string, d: string) => argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k: string) => argv.includes('--' + k);
const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'getImageData' || k === 'createImageData' ? (_a: number, _b: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ctx), set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) }, Path2D: class { constructor() { return ctx as object; } }, fetch: async () => new Response(fs.readFileSync(src + '/public/chars/pack.bin')) });
await loadPack('x');

const [W, H] = opt('size', has('match') ? '130x170' : '150x200').split('x').map(Number), SS = 2, w = W * SS, h = H * SS, cols = +opt('cols', '10'), dist = +opt('dist', has('match') ? '24' : '5'), high = +opt('high', has('match') ? '12' : '1.4'), fov = +opt('fov', has('match') ? '6.5' : '25');
const rows = argv.filter(a => !a.startsWith('--')).map(r => { const [name, t = '0-0', side, id] = r.split(':'), [a, st] = t.split('+'), [from, to = from] = a.split('-').map(Number); return { name, side: side ? +side : 1.57, id: id || 'zeke', ticks: Array.from({ length: Math.floor((to - from) / (+st || 1)) + 1 }, (_, i) => from + i * (+st || 1)) }; });
const tall = rows.map(r => Math.ceil(r.ticks.length / cols)), OW = cols * W, OH = tall.reduce((a, b) => a + b, 0) * H, img = new Uint8Array(OW * OH * 3), col = new Float32Array(w * h * 3), z = new Float32Array(w * h), shade = new Uint8Array(w * h);
/* a 3x5 font for tick numbers */
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const number = (n: number, X: number, Y: number) => { String(n).split('').forEach((d, i) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (DIG[+d]?.[y * 3 + x] === '1') for (let q = 0; q < 4; q++) { const o = ((Y + 4 + y * 2 + (q >> 1)) * OW + X + 4 + i * 8 + x * 2 + (q & 1)) * 3; img[o] = img[o + 1] = img[o + 2] = 255; } }); };
const lamp = new THREE.Vector3(0.45, 0.8, 0.55).normalize(), cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 200), VP = new THREE.Matrix4(), v = new THREE.Vector3(), m = new THREE.Matrix4(), hex = (c: string) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };

function tri(P: Float32Array, a: number, b: number, c: number, put: (o: number) => void, test: boolean) {
  const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], cx = P[c * 3], cy = P[c * 3 + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) return;
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, t = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, s = 1 - u - t; if (u < 0 || t < 0 || s < 0) continue; const o = y * w + x; if (test) { const d = u * P[a * 3 + 2] + t * P[b * 3 + 2] + s * P[c * 3 + 2]; if (d >= z[o]) continue; z[o] = d; } put(o); }
}
const sphere = new THREE.IcosahedronGeometry(0.13, 3).getAttribute('position'), project = (x: number, y: number, zz: number, P: Float32Array, i: number) => { v.set(x, y, zz).applyMatrix4(VP); P[i * 3] = (v.x * 0.5 + 0.5) * w; P[i * 3 + 1] = (0.5 - v.y * 0.5) * h; P[i * 3 + 2] = v.z; };

/** --log: what was asked of the body and what the legs could do about it, own frame, centimetres and degrees. */
function log(k: number, ch: any, p: any, b: any) {
  const q = ch.pose, c = (n: string, u = 100) => (q[PK[n]] * u).toFixed(0), hip = ch.rig.bones[0].position, foot = [0, 1].map(s => { const o = s ? 'R' : 'L', f = ch.rig.footPos[s], F = ch.feet.f[s]; return `${o}[${F.key || (F.planted ? 'pin' : 'air')} ${c('ftX' + o)},${c('ftY' + o)},${c('ftZ' + o)} p${c('ftP' + o, 57)} y${c('ftW' + o, 57)} miss ${(Math.hypot(f.x - q[PK['ftX' + o]], f.z - q[PK['ftZ' + o]]) * 100).toFixed(1)}]`; });
  console.log(`${k} act ${p.act}@${p.actT} v ${Math.hypot(p.vx, p.vz).toFixed(1)} hip ${(hip.y * 100).toFixed(0)} (ask ${c('hipY')} root ${c('rootY')}) z ${(hip.z * 100).toFixed(0)} trunk ${((q[PK.hipRX] + q[PK.spRX] + q[PK.chRX]) * 57.3).toFixed(0)} ${foot.join(' ')}${b ? ` ball ${ch.actor.m.bx.toFixed(2)},${b.y.toFixed(2)},${ch.actor.m.bz.toFixed(2)}` : ''}`);
}
let row0 = 0; rows.forEach((r, j) => {
  const play = r.name.startsWith('play=') ? r.name.slice(5) : '', sc = play ? null : scenario(r.name), keeper = !!sc && sc.body >= 6, look = keeper || r.id === 'dave' ? DAVE_LOOK : ROSTER.find((q: { id: string }) => q.id === r.id)!.look, ch = new Character(look, null, 'low', 'fistpump'); ch.setLod(1);
  const g = (ch as unknown as { built: { lods: THREE.BufferGeometry[] } }).built.lods[1], ix = g.index!.array, P0 = g.getAttribute('position'), SI = g.getAttribute('skinIndex'), SW = g.getAttribute('skinWeight'), MT = g.getAttribute('aMat'), used = [...new Set(ix)] as number[], pos = new Float32Array(P0.count * 3), scr = new Float32Array(P0.count * 3), flat = new Float32Array(P0.count * 3), bs = new Float32Array(sphere.count * 3);
  const paint: Record<number, number[]> = {}, pick = (c: string, ...ns: (keyof typeof MAT)[]) => ns.forEach(n => { paint[MAT[n]] = hex(c); }); pick(look.skin, 'skin'); pick(look.hairColor, 'hair', 'brow', 'beard'); pick(look.topColor, 'top', 'top2', 'topRib', 'topTrim', 'sleeve'); pick(look.bottomColor === '#1d1f24' ? '#3a3f4a' : look.bottomColor, 'bottom', 'bottomRib', 'bottomTrim', 'legging'); pick('#f2f2f2', 'eye', 'shoe', 'shoe2', 'lace', 'glove', 'china'); pick('#888888', 'sole', 'sole2'); pick(look.sockColor, 'sock', 'sock2');
  const states: { p: any; b: any }[] = [], last = Math.max(...r.ticks), still = { x: 0, y: 0, z: 0, face: Math.PI / 2 }; if (sc) for (let k = 0; k <= last; k++) { sc.step(k); states.push(structuredClone({ p: sc.state.players[sc.body], b: sc.state.ball })); }
  const mid = states[r.ticks[r.ticks.length >> 1]]?.p ?? still;
  for (let k = 0; k <= last; k++) {
    const p = states[k]?.p ?? still, ball = states[k]?.b; if (play) ch.play(play, 1 / 60, 1 + k / 60); else ch.update(p, ball, 1 / 60, (k + 1) / 60); const at = r.ticks.indexOf(k); if (at < 0) continue; if (has('log')) log(k, ch, p, ball);
    ch.root.updateMatrixWorld(true); const S = ch.rig.skeleton, M = S.bones.map((b: THREE.Bone, i: number) => m.multiplyMatrices(b.matrixWorld, S.boneInverses[i]).toArray());
    for (const n of used) { let x = 0, y = 0, q = 0; const a = P0.getX(n), b = P0.getY(n), c = P0.getZ(n); for (let e = 0; e < 4; e++) { const k2 = SW.getComponent(n, e); if (!k2) continue; const T = M[SI.getComponent(n, e)]; x += k2 * (T[0] * a + T[4] * b + T[8] * c + T[12]); y += k2 * (T[1] * a + T[5] * b + T[9] * c + T[13]); q += k2 * (T[2] * a + T[6] * b + T[10] * c + T[14]); } pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = q; }
    const o = has('fix') ? mid : p, yaw = r.side - (play ? Math.PI / 2 : 0), up = has('match') ? 0 : (o.y ?? 0) * 0.8, aim = has('match') ? 0.8 : 0.95; cam.position.set(o.x + Math.cos(-yaw) * dist, high + up, o.z + Math.sin(-yaw) * dist); cam.lookAt(o.x, aim + up, o.z); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    for (const n of used) { project(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2], scr, n); const y = Math.max(0, pos[n * 3 + 1]); project(pos[n * 3] - (lamp.x / lamp.y) * y, 0, pos[n * 3 + 2] - (lamp.z / lamp.y) * y, flat, n); }
    z.fill(9); shade.fill(0); for (let i = 0; i < ix.length; i += 3) tri(flat, ix[i], ix[i + 1], ix[i + 2], q => { shade[q] = 1; }, false);
    if (ball) { for (let i = 0; i < sphere.count; i++) { const y = ball.y + sphere.getY(i); project(ball.x + sphere.getX(i) - (lamp.x / lamp.y) * y, 0, ball.z + sphere.getZ(i) - (lamp.z / lamp.y) * y, bs, i); } for (let i = 0; i < sphere.count; i += 3) tri(bs, i, i + 1, i + 2, q => { shade[q] = 1; }, false); }
    { // floor: half-metre boards, so feet that slip can be seen to
      const inv = VP.clone().invert(), n = new THREE.Vector3(), f = new THREE.Vector3(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x + 0.5) / w * 2 - 1, Y = 1 - (y + 0.5) / h * 2; n.set(X, Y, -1).applyMatrix4(inv); f.set(X, Y, 1).applyMatrix4(inv); const q = (y * w + x) * 3, t = n.y / (n.y - f.y); let c = 0.13; if (t > 0 && t < 1 && f.y < n.y) { const gx = n.x + (f.x - n.x) * t, gz = n.z + (f.z - n.z) * t; c = (Math.floor(gx * 2) + Math.floor(gz * 2)) & 1 ? 0.2 : 0.235; if (shade[y * w + x]) c *= 0.4; } col[q] = c; col[q + 1] = c * 1.03; col[q + 2] = c * 1.1; }
    }
    const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), eye = cam.position;
    const draw = (Q: Float32Array, R: Float32Array, a: number, b: number, c: number, base: number[]) => { A.set(Q[b * 3] - Q[a * 3], Q[b * 3 + 1] - Q[a * 3 + 1], Q[b * 3 + 2] - Q[a * 3 + 2]); B.set(Q[c * 3] - Q[a * 3], Q[c * 3 + 1] - Q[a * 3 + 1], Q[c * 3 + 2] - Q[a * 3 + 2]); N.crossVectors(A, B).normalize(); A.set(eye.x - Q[a * 3], eye.y - Q[a * 3 + 1], eye.z - Q[a * 3 + 2]); if (N.dot(A) < 0) N.negate(); const l = 0.22 + 0.16 * (N.y * 0.5 + 0.5) + 0.75 * Math.max(0, N.dot(lamp)); tri(R, a, b, c, o => { col[o * 3] = base[0] * l; col[o * 3 + 1] = base[1] * l; col[o * 3 + 2] = base[2] * l; }, true); };
    const cx = p.x, grey = [0.25, 0.25, 0.27]; void cx; for (let i = 0; i < ix.length; i += 3) { const mt = MT.getX(ix[i]); let base = paint[mt] ?? grey; if (mt === MAT.shoe || mt === MAT.shoe2 || mt === MAT.sock || mt === MAT.sock2) { const b = SI.getX(ix[i]), left = S.bones[b].name.endsWith('L'); if (mt === MAT.shoe || mt === MAT.shoe2) base = left ? [0.9, 0.2, 0.15] : [0.25, 0.55, 0.95]; } draw(pos, scr, ix[i], ix[i + 1], ix[i + 2], base); } // left shoe red, right shoe blue, whoever wears them
    if (ball) { const q = new Float32Array(sphere.count * 3); for (let i = 0; i < sphere.count; i++) { q[i * 3] = ball.x + sphere.getX(i); q[i * 3 + 1] = ball.y + sphere.getY(i); q[i * 3 + 2] = ball.z + sphere.getZ(i); project(q[i * 3], q[i * 3 + 1], q[i * 3 + 2], bs, i); } for (let i = 0; i < sphere.count; i += 3) draw(q, bs, i, i + 1, i + 2, [0.95, 0.75, 0.08]); }
    const X0 = (at % cols) * W, Y0 = (row0 + Math.floor(at / cols)) * H; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let q = 0; q < SS * SS; q++) s += col[((y * SS + ((q / SS) | 0)) * w + x * SS + (q % SS)) * 3 + c]; img[((Y0 + y) * OW + X0 + x) * 3 + c] = Math.min(255, 255 * Math.pow(s / (SS * SS), 1 / 2.2)); } number(k, X0, Y0);
  }
  ch.dispose(); row0 += tall[j];
});
/* PNG */
const crc = (b: Uint8Array) => zlib.crc32(b) >>> 0, chunk = (t: string, d: Uint8Array) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4, 'latin1'); o.set(d, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; }, raw = Buffer.alloc(OH * (OW * 3 + 1)); for (let y = 0; y < OH; y++) raw.set(img.subarray(y * OW * 3, (y + 1) * OW * 3), y * (OW * 3 + 1) + 1);
const hd = Buffer.alloc(13); hd.writeUInt32BE(OW, 0); hd.writeUInt32BE(OH, 4); hd[8] = 8; hd[9] = 2; fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', new Uint8Array(0))])); console.log(file, OW + 'x' + OH);
