// Sheets for judging movement. Each returns what window.view hands back; see shoot.mjs for how they are run.
const num = v => (v === undefined || v === '' ? undefined : +v), range = s => { const [a, st] = s.split('+'), [from, to] = a.split('-').map(Number); return Array.from({ length: Math.floor((to - from) / (+st || 1)) + 1 }, (_, i) => from + i * (+st || 1)); };
export const ANIM_SHEETS = {
  /** film scenario:from-to[+step]:side:id ... consecutive frames, wrapped, one block per scenario. side in radians round the body: 0 front, 1.57 its left. */
  film: (p, ...rows) => p.evaluate(([r, w, h]) => { window.grid.visible = true; return window.view.anim(r, w, h); }, [rows.map(r => { const [name, t, side, id] = r.split(':'); return { name, ticks: range(t), side: num(side) ?? 1.57, id: id || undefined, wrap: +(process.env.COLS || 10), dist: +(process.env.DIST || 4.6), high: num(process.env.HIGH) }; }), +(process.env.TW || 150), +(process.env.TH || 200)]),
  /** onion scenario:from-to+step:side:id */
  onion: (p, a) => p.evaluate(([r, w, h]) => window.view.onion(r, w, h), [(() => { const [name, t, side, id] = a.split(':'), k = range(t); return { name, from: k[0], to: k[k.length - 1], step: (k[1] ?? k[0] + 1) - k[0], side: num(side) ?? 1.57, id: id || undefined }; })(), 1500, 460]),
  /** poses name[@seconds]:id ... named performances, front three-quarter view. */
  poses: (p, ...rows) => p.evaluate(([shots, cols, w, h]) => window.view.sheet(shots, cols, w, h), [rows.map(r => { const [n, id, yaw] = r.split(':'), [name, t] = n.split('@'); return { id: id || 'zeke', play: name, t: +(t || 2), yaw: num(yaw) ?? -0.25, cam: [0, 1.15, 5.2, 0, 0.95, 0], fov: 25, label: `${id || ''} ${n}` }; }), +(process.env.COLS || 7), +(process.env.TW || 210), +(process.env.TH || 330)]),
};
