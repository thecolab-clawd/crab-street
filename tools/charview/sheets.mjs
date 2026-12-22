import fs from 'node:fs';
// What each contact sheet shows. Every function drives window.view and returns its info.
const sheet = (p, shots, cols, w, h) => p.evaluate(([s, c, w, h]) => window.view.sheet(s, c, w, h), [shots, cols, w, h]);
const FACE = (yaw = 0, d = 1.15) => ({ cam: [0, 1.66, d, 0, 1.635, 0], fov: 21, yaw });
const FULL = (yaw = 0) => ({ cam: [0, 1.15, 5.2, 0, 0.93, 0], fov: 22, yaw });
const items = (p, slot) => p.evaluate(s => window.view.COSMETICS.filter(c => c.slot === s).map(c => c.id), slot);
const TOP = (yaw = 0.45) => ({ cam: [0, 1.32, 3.1, 0, 1.18, 0], fov: 19, yaw }), LEG = (yaw = 0.5) => ({ cam: [0, 0.75, 3.4, 0, 0.5, 0], fov: 19, yaw });
const HC = ['#2c1d14', '#17130f', '#94602f', '#c2562a', '#dcc07c', '#4a2f1d'], SK = ['#efc1a2', '#6b3e26', '#cf9468', '#f6d3bd', '#a0643c', '#51301f'];
// Heads sit at different heights; the roster source says how tall each person is.
const TALL = Object.fromEntries([...fs.readFileSync(new URL('../../shared/content/roster.ts', import.meta.url), 'utf8').matchAll(/id: '(\w+)'[\s\S]*?height: ([\d.]+)/g)].map(m => [m[1], +m[2]])); TALL.dave = 1.04;
const BODYH = { stocky: -0.05, tall: 0.03, curvy: -0.025 }, BUILD = { mele: 'stocky', gordon: 'tall', zeke: 'tall', ingrid: 'curvy', faisal: 'stocky', sol: 'curvy', shane: 'stocky', dave: 'tall' };
const headCam = (id, d = 1.5, up = 0) => { const y = (1.64 + (BODYH[BUILD[id]] ?? 0)) * (TALL[id] ?? 1) - (id === 'clawd' ? 0.24 : 0) + up; return [0, y + 0.02, id === 'clawd' ? d * 2 : d, 0, y, 0]; };
export const SHEETS = {
  /** faces [yaw] [size] [ids|all] [play] [lod]: every head in the cast at portrait size. */
  faces: async (p, yaw = '0.35', size = '300', who = 'all', play = 'idle', lod = '0', dist = '1.5') => { const ids = who === 'all' ? [...await p.evaluate(() => window.view.ROSTER), 'dave'] : who.split('+'), n = +size, ys = yaw.split('/'); return sheet(p, ids.flatMap(id => ys.map(y => ({ cam: headCam(id, +dist), fov: 21, yaw: +y, id, play, lod: +lod }))), who === 'all' ? 8 : ys.length * Math.max(1, Math.floor(4 / ys.length)), n, Math.round(n * 1.16)); },
  shoes: async (p, yaw = '0.9') => { const ids = await items(p, 'shoes'); return sheet(p, ids.map((t, i) => ({ cam: [0, 0.32, 1.9, 0, 0.12, 0.03], fov: 17, yaw: +yaw, label: t, look: { shoes: t, hair: 'crop', socks: t === 'jandal' ? 'none' : 'crew', bottom: 'shorts', shoeColor: ['#f3efe4', '#1d1f24', '#e2472e', '#f3efe4', '#2c6fd1', '#8a6240', '#1d1f24', '#1d1f24', '#f3efe4'][i % 9], shoeColor2: ['#e2472e', '#f4c22b', '#f3efe4', '#19a7a0'][i % 4] } })), 5, 380, 300); },
  hats: async (p, yaw = '0.6', hair = 'waves') => { const a = await items(p, 'hat'), g = await items(p, 'glasses'), m = await items(p, 'mask'), n = await items(p, 'neck'); const V = { cam: [0, 1.7, 2.2, 0, 1.62, 0], fov: 18, yaw: +yaw }; return sheet(p, [...a.map(t => ({ ...V, label: t, look: { hat: t, hair, top: 'tee', topColor2: '#2c6fd1' } })), ...g.slice(1).map(t => ({ ...V, label: t, look: { glasses: t, hair: 'crop', top: 'tee' } })), ...m.slice(1).map(t => ({ ...V, label: t, look: { mask: t, hair: 'fade', top: 'tee' } })), ...n.slice(1).map(t => ({ ...V, label: t, look: { neck: t, hair: 'buzz', top: 'tee', topColor: '#53565c' } }))], 8, 245, 300); },
  one: (p, id, play = 'idle', t = '1') => sheet(p, [0.5, 1.57, 3.6].map(y => ({ ...FULL(y), id, play, t: +t })), 3, 600, 1000),
  bust: (p, id) => sheet(p, [0, 0.6, 2.6].map(y => ({ cam: [0, 1.6, 2.6, 0, 1.5, 0], fov: 20, yaw: y, id })), 3, 620, 760),
  roster: async (p, play = 'idle') => { const ids = await p.evaluate(() => window.view.ROSTER); return p.evaluate(([i, pl]) => window.view.lineup(i, 0.9, 2600, 520, [0, 1.35, 13.2, 0, 1.0, 0], 11.6, pl), [ids, play]); },
  /** exprs ids: rest, blink stages and every acting face for each person. */
  exprs: (p, who, size = '240', yaw = '0.3') => { const F = [['rest', null], ['blink half', null, 0.5], ['blink', null, 1], ['focus', 'focus'], ['effort', 'effort'], ['joy', 'joy'], ['cheeky', 'cheeky'], ['shock', 'shock'], ['gutted', 'gutted'], ['haughty', 'haughty']]; return sheet(p, who.split('+').flatMap(id => F.map(([label, face, blink]) => ({ cam: headCam(id, 1.2, -0.01), fov: 21, yaw: +yaw, id, label, face, blink }))), 10, +size, Math.round(+size * 1.1)); },
  /** hair [yaw] [from] [count] [size] [hat] */
  hair: async (p, yaw = '0.6', from = '0', count = '12', size = '330', hat = 'none') => { const ids = (await items(p, 'hair')).slice(+from, +from + +count); return sheet(p, ids.map((t, i) => ({ cam: [0, 1.7, 2.3, 0, 1.63, 0], fov: 18, yaw: +yaw, label: t, look: { hair: t, hat, hairColor: HC[i % 6], hairTip: HC[i % 6], skin: SK[i % 6], head: i % 8, top: 'tee' } })), 6, +size, Math.round(+size * 1.2)); },
  beard: async (p, yaw = '0.5') => { const ids = await items(p, 'beard'); return sheet(p, ids.map((t, i) => ({ ...FACE(+yaw, 1.3), label: t, look: { beard: t, hair: 'crop', hairColor: HC[i % 6], hairTip: HC[i % 6], skin: SK[i % 6] } })), 5, 360, 420); },
  tops: async (p, yaw = '0.45') => { const ids = await items(p, 'top'); return sheet(p, ids.map((t, i) => ({ ...TOP(+yaw), label: t, look: { top: t, hair: 'shaved', topPattern: t === 'swanny' ? 'checks' : 'plain', topColor: ['#e2472e', '#f3efe4', '#2c6fd1', '#1f5b45', '#f4c22b', '#6a3fa8'][i % 6], topColor2: '#1d1f24' } })), 6, 330, 430); },
  legs: async (p, yaw = '0.5') => { const ids = await items(p, 'bottom'), so = await items(p, 'socks'); return sheet(p, [...ids.map((t, i) => ({ ...LEG(+yaw), label: t, look: { bottom: t, hair: 'shaved', shoes: 'barefoot', socks: 'crew', bottomColor: ['#1f2f5c', '#53565c', '#e2472e', '#c9ae82', '#1d1f24'][i % 5] } })), ...so.map(t => ({ ...LEG(+yaw), label: 'sock ' + t, look: { socks: t, shoes: 'barefoot', bottom: 'shorts' } }))], 7, 270, 420); },
  /** Close-up of a roster member or of slot=value pairs joined by +: zoom <id|hair=crop+top=tee> y dist yaw[/yaw...] [lod] */
  zoom: (p, who, y = '1.6', d = '1.2', yaws = '0.5', lod = '0', play = 'idle', t = '1') => sheet(p, yaws.split('/').map(q => ({ cam: [0, +y + 0.02, +d, 0, +y, 0], fov: 21, yaw: +q, lod: +lod, play, t: +t, ...(who.includes('=') ? { look: Object.fromEntries(who.split('+').map(k => k.split('='))) } : { id: who }) })), yaws.split('/').length, 900, 900),
  /** anim name:t/t/t[:side[:id]] ... : the sim's own timing, one row each. side = camera angle round the body in radians (0 front, 1.57 its left). */
  anim: (p, ...rows) => p.evaluate(([r]) => { window.grid.visible = true; return window.view.anim(r, 250, 330); }, [rows.map(r => { const [name, ticks, side, id] = r.split(':'); return { name, ticks: ticks.split('/').map(Number), ...(side ? { side: +side } : {}), ...(id ? { id } : {}) }; })]),
  /** plays name name ...: eight moments of each menu/celebration loop. */
  plays: (p, id, step, ...names) => sheet(p, names.flatMap(n => Array.from({ length: 8 }, (_, i) => ({ cam: [0, 1.15, 5.6, 0, 0.95, 0], fov: 25, yaw: 0.45, id, play: n, t: 0.15 + i * +step, label: n + ' ' + (0.15 + i * +step).toFixed(2) }))), 8, 240, 300),
  crowd: (p, near = '') => p.evaluate(n => window.view.crowd(1500, 560, n), !!near),
  /** Bare sculpt, all round. */
  nude: p => sheet(p, [0, 0.7, 1.57, 3.14].map(y => ({ ...FULL(y), look: { hair: 'shaved', top: 'x', bottom: 'x', socks: 'none', shoes: 'x' }, label: 'yaw ' + y })), 4, 440, 900),
  face: (p, id = '') => sheet(p, [0, 0.6, 1.57].map(y => ({ ...FACE(y), ...(id && id !== '-' ? { id } : { look: { hair: 'shaved' } }) })), 3, 620, 760),
};
