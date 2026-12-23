// The stands: people from the players' own wardrobe (tools/bake/part_crowd.ts), one draw call a stand.
// Each has a body, a temper and a few ways of sitting. The poses are solved here, sixteen bones a head, and handed to the vertex shader in a table; heads follow the ball, each in its own time.
import * as THREE from 'three';
import { getPart, hasPart, type Part } from './pack.ts';
import { CrowdBody, K, NK } from './crowdrig.ts';
import { CROWD_FRAG, CROWD_NOR, CROWD_POS, CROWD_VERT, MOVE, WEAR } from './crowdlook.ts';
import { foldTexture } from './folds.ts';
import { WATCH } from './watch.ts';
export interface CrowdSpot { x: number; y: number; z: number; yaw: number; seated?: boolean; }
export interface CrowdOpts { seed?: number; shadows?: boolean; colors?: string[]; }
export interface Crowd { mesh: THREE.Object3D; update(dt: number, time: number, excitement: number): void; dispose(): void; }

/** A seated spot gives the height of the seat; the feet belong this far below it. */
const SEAT = 0.41, KINDS = 15;
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Skin with the hair that goes with it. */
const SKINS: [string, number, string[]][] = [['#efc3a2', 1, ['#4d2f1c', '#8a5a2b', '#c39a58', '#a8401f', '#2a1b13']], ['#e0a67e', 0.85, ['#2a1b13', '#4d2f1c', '#8a5a2b']], ['#c98f62', 0.6, ['#17120f', '#2a1b13']], ['#a56a42', 0.35, ['#17120f', '#1d1410']], ['#784830', 0.12, ['#120e0c']], ['#50301f', 0, ['#0f0c0a']], ['#d9a07a', 0.75, ['#17120f', '#2a1b13']]];
const LEGS: [string, number][] = [['#2b3a57', 1], ['#3d5273', 1], ['#1d222d', 1], ['#23252a', 0], ['#5f5341', 0], ['#33392f', 0], ['#5d646d', 1]], HATS = ['#22262c', '#5b2f2a', '#2f4257', '#6b5a3c', '#3c4a3b', '#8b867a'];

type Pose = Float32Array; type V = [number, number, number];
interface Body { kind: number; body: CrowdBody; part: Part }
interface Person { b: CrowdBody; seat: number; sits: boolean; lean: boolean; calm: Pose[]; keen: Pose; up: Pose; now: Pose; which: number; next: number; seed: number; cool: number; quick: number; x: number; y: number; z: number; yaw: number; size: number; style: number; clap: number; gaze: number; hy: number; hp: number; mood: number; shout: number }
let cast: Body[] | null = null, castOf: Part | null = null;
const people = (): Body[] => { if (!hasPart('crowd-0')) return []; if (cast && castOf === getPart('crowd-0')) return cast; castOf = getPart('crowd-0'); return cast = Array.from({ length: KINDS }, (_, kind) => { const part = getPart('crowd-' + kind); return { kind, part, body: new CrowdBody(String(part.meta.joints).split(' ').map(Number)) }; }); };

/** One level of one person, with only the corners it uses. */
function level(p: Part, l: number): THREE.BufferGeometry {
  const map = new Map<number, number>(), idx: number[] = []; for (const v of p.lods[l]) { let q = map.get(v); if (q === undefined) map.set(v, q = map.size); idx.push(q); }
  const n = map.size, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), bind = new Float32Array(n * 3), bone = new Uint8Array(n * 4), w = new Uint8Array(n * 4), what = new Float32Array(n * 4);
  for (const [v, q] of map) { for (let k = 0; k < 3; k++) { pos[q * 3 + k] = p.pos[v * 3 + k]; nor[q * 3 + k] = p.nor[v * 3 + k]; bind[q * 3 + k] = p.rest[v * 3 + k]; } for (let k = 0; k < 4; k++) { bone[q * 4 + k] = p.bi[v * 4 + k]; w[q * 4 + k] = p.bw[v * 4 + k]; } what.set([p.mat[v], p.ao[v] / 255, p.paint[v * 4] / 255, p.paint[v * 4 + 1] / 255], q * 4); if (Math.abs(bind[q * 3]) + Math.abs(bind[q * 3 + 1]) + Math.abs(bind[q * 3 + 2]) < 1e-3) bind.fill(0, q * 3, q * 3 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aBind', new THREE.BufferAttribute(bind, 3)); g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4)); g.setAttribute('aBoneW', new THREE.BufferAttribute(w, 4, true)); g.setAttribute('aWhat', new THREE.BufferAttribute(what, 4)); g.setIndex(idx); return g;
}

const scratch = new Float32Array(MOVE * 4), tmp = [0, 0, 0];
/** Builds a pose. Hands are given in the person's own frame when `world`, from the chest when not. */
function pose(b: CrowdBody, o: Partial<Record<keyof typeof K, number>>, L: V, R: V, world = false): Pose {
  const p = new Float32Array(NK); for (const k in o) p[K[k as keyof typeof K]] = o[k as keyof typeof K]!; if (world) b.solve(p, 0, scratch, 0);
  [L, R].forEach((h, i) => { const c = world ? b.toChest(h[0], h[1], h[2], tmp) : h; for (let k = 0; k < 3; k++) p[(i ? K.rx : K.lx) + k] = c[k]; }); return p;
}
type Seated = 'knees' | 'lap' | 'folded' | 'phone' | 'chin' | 'back' | 'cup' | 'turnL' | 'turnR';
function sitting(b: CrowdBody, how: Seated, seat: number, r: () => number): Pose {
  const hip = seat + 0.095, far = 0.38 + r() * 0.12, wide = 0.09 + r() * 0.09, cross = r() < 0.22, f = { flx: wide, fly: 0, flz: far, frx: -wide, fry: 0, frz: far - 0.05 + r() * 0.1 }, base = { py: hip, pz: 0, ...f, ...(cross ? { flx: -0.05, flz: far + 0.06, frx: 0.05, frz: far - 0.06 } : {}) }, top = hip + 0.11, j = () => (r() - 0.5) * 0.04;
  if (how === 'knees') return pose(b, { ...base, pitch: 0.28, spine: 0.42, lp: 0.45, rp: 0.45, lh: 0.2, rh: 0.2, side: j() * 2 }, [0.05 + j(), top + 0.06, 0.44], [-0.04 + j(), top + 0.045, 0.47], true);
  if (how === 'chin') return pose(b, { ...base, pitch: 0.3, spine: 0.4, side: -0.08, lp: 0.3, rp: 0.1, lh: 0.2, rh: 0.9 }, [0.0, 0.0 - 0.18, 0.24], [-0.05, 0.13, 0.2]);
  if (how === 'back') return pose(b, { ...base, pz: 0.04, pitch: -0.3, spine: 0.12, lp: 0.2, rp: 0.2 }, [0.12 + j(), top + 0.03, 0.2], [-0.13 + j(), top + 0.03, 0.2], true);
  if (how === 'folded') return pose(b, { ...base, pitch: -0.1, spine: 0.14, lp: 0.32, rp: 0.32 }, [-0.045, -0.05, 0.215], [0.05, -0.095, 0.235]);
  if (how === 'phone') return pose(b, { ...base, pitch: 0.0, spine: 0.24, lp: 0.2, rp: 0.15, rh: 0.35, lh: 0.35 }, [0.075, 0.09, 0.34], [-0.045, 0.11, 0.34]);
  if (how === 'cup') return pose(b, { ...base, pitch: 0.04, spine: 0.2, side: 0.05, lp: 0.25, rp: 0.12 }, [0.15, -0.23, 0.24], [-0.13, -0.05, 0.33]);
  const t = how === 'turnL' ? 1 : how === 'turnR' ? -1 : 0; return pose(b, { ...base, pitch: 0.02, spine: 0.2, yaw: t * 0.22, twist: t * 0.38, side: -t * 0.08, lp: 0.25, rp: 0.25, lh: 0.25, rh: 0.25 }, [0.05 + j(), top + 0.02, 0.19 + r() * 0.08], [-0.05 + j(), top + 0.035, 0.22 + r() * 0.08], true);
}
type Standing = 'folded' | 'pockets' | 'hips' | 'loose' | 'rail' | 'phone' | 'cup';
function standing(b: CrowdBody, how: Standing, r: () => number, rail = 1.2): Pose {
  const wide = 0.1 + r() * 0.07, tip = (r() - 0.5) * 0.12, base = { py: b.tall - 0.012, px: tip * 0.4, roll: tip, side: -tip * 1.6, flx: wide, frx: -wide, flz: 0.02 + r() * 0.08, frz: -r() * 0.06 };
  if (how === 'rail') return pose(b, { ...base, py: b.tall - 0.03, pz: -0.12, pitch: 0.24, spine: 0.16, flz: -0.08, frz: -0.24 - r() * 0.1, lp: 0.55, rp: 0.55, lh: 0.3, rh: 0.3 }, [0.13, rail + 0.045, 0.3], [-0.1, rail + 0.05, 0.33], true);
  if (how === 'pockets') return pose(b, { ...base, spine: 0.08, lp: 0.55, rp: 0.55 }, [0.19, b.tall + 0.05, 0.11], [-0.19, b.tall + 0.05, 0.11], true);
  if (how === 'hips') return pose(b, { ...base, lp: 1, rp: 1, lh: 0.7, rh: 0.7 }, [0.215, b.tall + 0.13, 0.03], [-0.215, b.tall + 0.13, 0.03], true);
  if (how === 'loose') return pose(b, { ...base, spine: 0.05 }, [0.26, b.tall - 0.1, 0.08], [-0.26, b.tall - 0.1, 0.06], true);
  if (how === 'phone') return pose(b, { ...base, spine: 0.06, lp: 0.2, rp: 0.15, rh: 0.35, lh: 0.35 }, [0.075, 0.15, 0.34], [-0.045, 0.17, 0.34]);
  if (how === 'cup') return pose(b, { ...base, lp: 0.6, rp: 0.12 }, [0.19, -0.33, 0.1], [-0.12, -0.05, 0.31]);
  return pose(b, { ...base, spine: 0.04, lp: 0.32, rp: 0.32 }, [-0.045, -0.05, 0.215], [0.05, -0.095, 0.235]);
}
/** On their feet: 0 both arms up, 1 two fists, 2 clapping overhead, 3 hands on head, 4 arm round the one to the left, 5 to the right. Nobody puts up one straight arm. */
function risen(b: CrowdBody, style: number, z: number, r: () => number): Pose {
  const wide = 0.11 + r() * 0.06, base = { py: b.tall - 0.02, pz: z, flx: wide, frx: -wide, flz: z + 0.03 + r() * 0.05, frz: z - 0.04 - r() * 0.05, spine: -0.06, lp: 0.7, rp: 0.7 };
  if (style === 0) return pose(b, { ...base, lh: 0.1, rh: 0.1 }, [0.3 + r() * 0.08, 0.58, 0.12], [-0.3 - r() * 0.08, 0.58, 0.12]);
  if (style === 1) return pose(b, { ...base, spine: 0.12, lp: 0.12, rp: 0.12, lh: 0.2, rh: 0.2 }, [0.23, 0.2, 0.25], [-0.23, 0.2, 0.25]);
  if (style === 2) return pose(b, { ...base, lp: 0.9, rp: 0.9 }, [0.06, 0.55, 0.24], [-0.06, 0.55, 0.24]);
  if (style === 3) return pose(b, { ...base, spine: -0.1, lp: 1.2, rp: 1.2, lh: 0.8, rh: 0.8 }, [0.13, 0.46, 0.05], [-0.13, 0.46, 0.05]);
  const s = style === 4 ? 1 : -1, near: V = [s * 0.5, 0.17, -0.02], fist: V = [-s * 0.2, 0.12, 0.27]; return pose(b, { ...base, side: s * 0.06, twist: s * 0.12 }, s > 0 ? near : fist, s > 0 ? fist : near);
}
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Rows of single seats become groups of friends with gaps between them. */
function gather(spots: CrowdSpot[], r: () => number): (CrowdSpot & { left: boolean; right: boolean })[] {
  const rows = new Map<string, CrowdSpot[]>(), out: (CrowdSpot & { left: boolean; right: boolean })[] = [], along = (s: CrowdSpot) => s.x * Math.cos(s.yaw) - s.z * Math.sin(s.yaw), deep = (s: CrowdSpot) => s.x * Math.sin(s.yaw) + s.z * Math.cos(s.yaw);
  for (const s of spots) { const k = [s.y.toFixed(1), deep(s).toFixed(1), s.yaw.toFixed(1), !!s.seated].join(); rows.set(k, [...(rows.get(k) ?? []), s]); }
  for (const row of rows.values()) {
    row.sort((a, b) => along(a) - along(b)); let i = 0;
    while (i < row.length) {
      const want = [1, 2, 2, 3, 3, 4, 5][Math.floor(r() * 7)]; let n = 1; while (n < want && i + n < row.length && along(row[i + n]) - along(row[i + n - 1]) < 1.9) n++;
      const mid = row.slice(i, i + n).reduce((s, q) => s + along(q), 0) / n, gap = 0.545;
      for (let k = 0; k < n; k++) { const s = row[i + k], d = Math.max(-0.6, Math.min(0.6, mid + (k - (n - 1) / 2) * gap - along(s))); out.push({ ...s, x: s.x + d * Math.cos(s.yaw), z: s.z - d * Math.sin(s.yaw), right: k > 0, left: k < n - 1 }); }
      i += n; const next = row[i]; if (next && row.length > 5 && along(next) - along(row[i - 1]) < 0.8 && r() < 0.6) i++; // an empty seat
    }
  }
  return out;
}

export function createCrowd(spots: CrowdSpot[], opts: CrowdOpts = {}): Crowd {
  const all = people(), r = rng(opts.seed ?? 1), pal = opts.colors ?? ['#a8473a', '#b8953c', '#3f6796', '#33594b', '#a9a496', '#6d5687', '#3f7f7b', '#33373f', '#8b9096', '#74404a'], pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  if (!all.length || !spots.length) return { mesh: new THREE.Group(), update() {}, dispose() {} };
  const seats = gather(spots, r).map(s => ({ ...s, rail: 0 }));
  // A few come down to the rail in front of the long side: elbows on the boards, close enough to be heard.
  const front = spots.filter(s => s.seated && s.y < 0.6 && s.z < -9.9 && Math.abs(s.yaw) < 0.3); if (front.length > 5) { const lo = Math.min(...front.map(s => s.x)), hi = Math.max(...front.map(s => s.x)); let x = lo + r(); while (x < hi) { const n = 1 + Math.floor(r() * 3); for (let k = 0; k < n && x < hi; k++) { seats.push({ x, y: 0, z: -9.0 - r() * 0.06, yaw: (r() - 0.5) * 0.3, seated: false, left: false, right: false, rail: 1.3 }); x += 0.62 + r() * 0.12; } x += 2.2 + r() * 2.6; } }
  const n = seats.length, levels = all.map(b => [level(b.part, 0), level(b.part, 1)]), kinds: number[] = seats.map(() => 0); let v = 0, ix = 0; for (const l of levels.flat()) { v += l.attributes.position.count; ix += l.index!.count; }
  const move = new Float32Array(MOVE * n * 4), worn = new Float32Array(WEAR * n * 4), table = (d: Float32Array, w: number) => { const t = new THREE.DataTexture(d, w, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, uMove = table(move, MOVE), uWear = table(worn, WEAR), v4 = (x: number, y: number, z: number, w: number) => ({ value: new THREE.Vector4(x, y, z, w) });
  const sits = seats.filter(s => s.seated).length > n / 2, uniforms = { uMove: { value: uMove }, uWear: { value: uWear }, uFolds: { value: foldTexture() }, uPullA: v4(0.1, 0.04, 0.7, 0.7), uPullL: sits ? v4(0.95, 0.95, 0.35, 0) : v4(0.3, 0.3, 0.2, 0), uPullB: v4(0.16, 0, sits ? 0.25 : 0, 1) };
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }); m.customProgramCacheKey = () => 'crab-stands';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${CROWD_VERT}`).replace('#include <beginnormal_vertex>', CROWD_NOR).replace('#include <begin_vertex>', CROWD_POS);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${CROWD_FRAG}\nvoid main() {`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nperson(diffuseColor.rgb, normal);\nroughnessFactor = gRough;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;');
  };
  const mesh = new THREE.BatchedMesh(n, v, ix, m), ids = levels.map(l => l.map(g => mesh.addGeometry(g))); levels.flat().forEach(g => g.dispose()); mesh.sortObjects = false; mesh.receiveShadow = true;
  const o = new THREE.Object3D(), c = new THREE.Color(), who: Person[] = [], dist = new Uint8Array(n), box = new THREE.Box3(), put = (i: number, k: number, hex: string, w: number) => { c.set(hex); worn.set([c.r, c.g, c.b, w], (i * WEAR + k) * 4); };
  let bag: number[] = []; const deal = () => { if (!bag.length) { bag = Array.from({ length: KINDS }, (_, i) => i); for (let i = KINDS - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } } return bag.pop()!; };
  seats.forEach((s, i) => {
    const kind = kinds[i] = deal(), b = all[kind].body, meta = all[kind].part.meta, size = 0.93 + r() * 0.13, lift = s.seated ? SEAT : 0, y = s.y - lift, seat = SEAT / size, z = 0.33, cool = r(), style = s.left && r() < 0.5 ? 4 : s.right && r() < 0.5 ? 5 : pick([0, 0, 1, 1, 1, 2, 2, 3]);
    const ways: Seated[] = ['knees', 'knees', 'lap' as Seated, 'folded', 'back', 'chin', ...(s.left ? ['turnL' as const] : []), ...(s.right ? ['turnR' as const] : [])], hold = r() < 0.1 ? 1 : r() < 0.18 ? 2 : 0, stand: Standing[] = ['folded', 'pockets', 'hips', 'loose', 'folded'];
    const calm = s.rail ? [standing(b, 'rail', r, s.rail / size), standing(b, 'rail', r, s.rail / size)] : s.seated ? (hold ? [sitting(b, hold === 1 ? 'phone' : 'cup', seat, r), sitting(b, hold === 1 ? 'phone' : 'cup', seat, r)] : [sitting(b, pick(ways), seat, r), sitting(b, pick(ways), seat, r)]) : hold ? [standing(b, hold === 1 ? 'phone' : 'cup', r), standing(b, hold === 1 ? 'phone' : 'cup', r)] : [standing(b, pick(stand), r), standing(b, pick(stand), r)];
    const keen = s.rail ? calm[0] : s.seated ? sitting(b, hold === 1 ? 'phone' : hold ? 'cup' : r() < 0.6 ? 'knees' : 'lap' as Seated, seat, r) : calm[0], up = hold ? standing(b, hold === 1 ? 'phone' : 'cup', r) : risen(b, style, s.seated ? z : s.rail ? -0.12 : 0, r); if (hold && s.seated) for (const k of [K.pz, K.flz, K.frz]) up[k] += z;
    who.push({ b, seat, sits: !!s.seated, lean: !!s.rail, calm, keen, up, now: calm[0].slice(), which: 0, next: r() * 12, seed: r() * 100, cool, quick: 3 + r() * 5, x: s.x, y, z: s.z, yaw: s.yaw + (r() - 0.5) * 0.16, size, style: hold ? 9 : style, clap: !hold && !s.rail && r() < 0.6 ? 1 : 0, gaze: hold === 1 && r() < 0.5 ? 1 : 0, hy: 0, hp: 0, mood: 0, shout: 0 });
    const p = who[i]; o.position.set(p.x, p.y, p.z); o.rotation.y = p.yaw; o.scale.setScalar(size); o.updateMatrix(); mesh.addInstance(ids[kind][1]); mesh.setMatrixAt(i, o.matrix); box.expandByPoint(o.position);
    const [skin, light, hairs] = pick(SKINS), age = Number(meta.age), [legs, denim] = pick(LEGS), bush = meta.top === 'swanny', shade = pick([-0.05, 0, 0.05]), coat = pick(pal), hair = age > 0.5 && r() < 0.75 ? pick(['#8d8a84', '#6f6a64', '#b9b5ad']) : pick(hairs), h = String(meta.hair), topKind = bush ? 4 : r() < 0.16 && meta.top !== 'puffer' ? 1 : r() < 0.18 ? 2 : meta.top === 'bomber' ? 3 : 0;
    put(i, 0, skin, light); put(i, 1, '#' + c.set(coat).offsetHSL(0, 0, shade).getHexString(), meta.beard === 'full' ? 1 : meta.beard === 'short' ? 0.8 : meta.beard === 'stubble' ? 0.4 : 0); put(i, 2, pick(['#b8b2a4', '#2a2d33', '#8f8a7c', pick(pal)]), topKind); put(i, 3, legs, denim); put(i, 5, pick(HATS), hold); put(i, 6, hair, r()); put(i, 7, pick(['#3a2414', '#2a190e', '#4d6275', '#4f5b38']), pick([0.03, 0.55, 0.62, 0.2]));
    worn.set([0, 0, h === 'shaved' ? 0.25 : 0.92, meta.sex === 'f' ? 0.75 : 0.9], (i * WEAR + 4) * 4);
  });
  box.expandByScalar(1); box.max.y += 1.6; mesh.boundingBox = box.clone(); mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  // The bones move people about inside their own space, so each gets room to do it in.
  mesh.getBoundingSphereAt = (_: number, t: THREE.Sphere) => { t.center.set(0, 0.95, 0.15); t.radius = 1.35; return t; };
  let seen = 2, wait = 1; const base = mesh.onBeforeRender.bind(mesh), eye = new THREE.Vector3(), t = new Float32Array(NK), nearest = 26;
  mesh.onBeforeRender = (...a: Parameters<typeof base>) => {
    seen = 2; const cam = a[2] as THREE.PerspectiveCamera; if (cam.isPerspectiveCamera) {
      // Whoever fills more than a sixth of the picture's height gets the close mesh, and never more than a couple of dozen at once.
      eye.setFromMatrixPosition(cam.matrixWorld); const f = Math.tan((cam.fov * Math.PI) / 360) * 2; let left = nearest; for (let i = 0; i < n; i++) { const p = who[i], d = Math.hypot(p.x - eye.x, p.y + 1 - eye.y, p.z - eye.z), big = 1.3 / (d * f), want = left > 0 && big > (dist[i] ? 0.15 : 0.17) ? 1 : 0; if (want) left--; if (want !== dist[i]) { dist[i] = want; mesh.setGeometryIdAt(i, ids[kinds[i]][want ? 0 : 1]); } }
    } base(...a);
  };
  let ex = 0, stamp = -1, idle = 9; const ball = new THREE.Vector3(0, 0.3, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  function step(dt: number, time: number) {
    const k0 = (q: number) => 1 - Math.exp(-dt * q);
    for (let i = 0; i < n; i++) {
      const p = who[i], want = Math.min(1, Math.max(0, ex * 1.5 - p.cool * 0.5)); p.mood += (want - p.mood) * k0(want > p.mood ? p.quick : 0.8 + p.quick * 0.12); const up = ease(0.42, 0.66, p.mood), keen = ease(0.14, 0.32, p.mood) * (1 - up);
      if ((p.next -= dt) < 0) { p.next = 7 + ((p.seed * 7919) % 11); p.seed = (p.seed * 1.37 + 3.1) % 100; p.which ^= 1; }
      const A = p.calm[p.which], q = p.now, kp = k0(2.2 + up * p.quick * 1.3), kh = k0(3 + up * p.quick * 1.3); for (let k = 0; k < NK; k++) { const w = A[k] + (p.keen[k] - A[k]) * keen, goal = w + (p.up[k] - w) * up; q[k] += (goal - q[k]) * (k >= K.lx ? kh : kp); t[k] = q[k]; }
      const s = p.seed, breath = Math.sin(time * 1.5 + p.cool * 40), slow = Math.sin(time * 0.43 + p.cool * 60), beat = time * (6.4 + p.cool * 1.3) + p.cool * 40, hop = p.sits || p.lean || 1 ? up * up * Math.max(0, p.mood - 0.6) * 2.5 : 0, j = Math.abs(Math.sin(beat * 0.5));
      t[K.spine] += 0.012 * breath; t[K.side] += 0.03 * slow; t[K.twist] += 0.03 * Math.sin(time * 0.31 + p.cool * 21); t[K.ly] += 0.004 * breath; t[K.ry] += 0.004 * breath;
      // Bouncing on the spot: knees first, then off the ground.
      if (hop > 0.01) { const air = 0.17 * hop * j * j, dip = 0.07 * hop * (1 - j); t[K.py] += air - dip; t[K.fly] += air * 0.9; t[K.fry] += air * 0.9; t[K.roll] += 0.05 * hop * Math.sin(beat * 0.5); }
      const clap = Math.max(p.clap * keen, p.style === 2 ? up : 0); if (clap > 0.01) { const hit = 0.5 + 0.5 * Math.cos(beat * 1.9), hy = p.style === 2 ? up : 0; for (const [x, sg] of [[K.lx, 1], [K.rx, -1]] as const) { t[x] += (sg * (0.035 + 0.13 * hit) - t[x]) * clap; t[x + 1] += (0.02 + 0.5 * hy + 0.02 * sg - t[x + 1]) * clap; t[x + 2] += (0.31 - 0.05 * hy - t[x + 2]) * clap; } t[K.lp] += (0.16 + 0.6 * hy - t[K.lp]) * clap; t[K.rp] += (0.16 + 0.6 * hy - t[K.rp]) * clap; }
      if (up > 0.01) { const a = Math.sin(beat), b2 = Math.sin(beat + 0.7); if (p.style === 1) { t[K.ly] += 0.09 * a * up; t[K.ry] += 0.09 * b2 * up; t[K.lz] += 0.05 * a * up; t[K.rz] += 0.05 * b2 * up; } else if (p.style === 0) { t[K.ly] += 0.05 * a * up; t[K.ry] += 0.05 * b2 * up; t[K.lx] += 0.04 * b2 * up; t[K.rx] -= 0.04 * a * up; } }
      // Eyes on the ball, chest a little way round with them; now and then to the phone or the next seat.
      const gx = ball.x - p.x, gz = ball.z - p.z, flat = Math.hypot(gx, gz), body = t[K.yaw] + t[K.twist], off = p.gaze && up < 0.3 || Math.sin(time * 0.21 + s) > 0.93 && up < 0.2, to = off ? (p.gaze ? 0 : body + 0.5 * Math.sin(s * 9)) : Math.max(-1.35, Math.min(1.35, wrap(Math.atan2(gx, gz) - p.yaw) + 0.1 * Math.sin(time * 0.6 + s))), down = off ? (p.gaze ? 0.35 : 0.06) : Math.atan2(p.y + (p.sits && up < 0.5 ? 1.2 : 1.6) * p.size - ball.y, Math.max(2, flat)) * 0.8 - 0.06;
      const kg = k0(2.5 + p.quick * 0.8); p.hy += (to - p.hy) * kg; p.hp += (down - p.hp) * kg; t[K.twist] += (p.hy - body) * 0.22; const left = p.hy - t[K.yaw] - t[K.twist]; t[K.hdY] = Math.max(-1.05, Math.min(1.05, left)); t[K.hdX] = Math.max(-0.75, Math.min(0.5, p.hp - t[K.pitch] - t[K.spine])); t[K.hdZ] = 0.05 * slow - 0.1 * t[K.side];
      p.shout += ((up > 0.5 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 2.1 + s)) : keen > 0.5 && Math.sin(time * 0.9 + s) > 0.7 ? 0.5 : 0) - p.shout) * k0(9);
      const at = i * MOVE * 4; p.b.solve(t, 0, move, at); move[at + 192] = p.shout;
    }
    uMove.needsUpdate = true;
  }
  let depth: THREE.MeshDepthMaterial | null = null; if (opts.shadows) { depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${CROWD_VERT}`).replace('#include <begin_vertex>', CROWD_POS); }; mesh.customDepthMaterial = depth; mesh.castShadow = true; }
  step(1, 0);
  return {
    mesh,
    update(dt, time, e) {
      const d = Math.min(1, Math.max(0, e)) - ex, f = Math.min(dt, 0.1); ex += d * (1 - Math.exp(-f * (d > 0 ? 5 : 1.1)));
      if (WATCH.stamp !== stamp) { stamp = WATCH.stamp; idle = 0; } else idle += f; if (idle < 1) ball.set(WATCH.x, WATCH.y, WATCH.z); else ball.set(9 * Math.sin(time * 0.37), 0.2, 4 * Math.sin(time * 0.53));
      // Stands out of shot sleep; the rest move thirty times a second.
      wait += f; if (seen > 0 && wait > 0.03) { step(Math.min(wait, 0.1), time); wait = 0; seen -= 0.1; }
    },
    dispose() { mesh.dispose(); m.dispose(); depth?.dispose(); uMove.dispose(); uWear.dispose(); },
  };
}
