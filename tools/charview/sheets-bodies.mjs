// Contact sheets for bodies and clothes.
const sheet = (p, shots, cols, w, h) => p.evaluate(([s, c, w, h]) => window.view.sheet(s, c, w, h), [shots, cols, w, h]);
const pairs = s => Object.fromEntries((s || '').split('+').filter(Boolean).map(k => { const [a, b] = k.split('='); return [a, b === 'true' ? true : b === 'false' ? false : isNaN(+b) ? b : +b]; }));
const COLS = ['#e2472e', '#f3efe4', '#2c6fd1', '#1f5b45', '#f4c22b', '#6a3fa8', '#53565c', '#1d1f24'];
export const KIT = { primary: '#d8432b', secondary: '#1d1f24', accent: '#f4c22b', pattern: 'sash', crest: 2 };
export const BODY_SHEETS = {
  /** bod a=b+c=d yaws [size]: the bare sculpt for each body type. */
  bods: (p, extra = '', yaws = '0/0.7/1.57/3.14', bodies = 'slim/athletic/stocky/tall/curvy', w = '230') => sheet(p, bodies.split('/').flatMap(b => yaws.split('/').map(y => ({ cam: [0, 1.0, 5.6, 0, 0.92, 0], fov: 20, yaw: +y, label: b, look: { body: b, hair: 'shaved', top: 'x', bottom: 'x', socks: 'none', shoes: 'x', ...pairs(extra) } }))), yaws.split('/').length * (bodies.split('/').length > 2 ? 2 : 1), +w, Math.round(+w * 2)),
  /** wear slot id/id/.. yaws lookpairs cam(y,dist) w h: any slot, any framing. */
  wear: (p, slot, ids, yaws = '0.45', extra = '', y = '1.18', d = '3.1', w = '360', h = '460', play = 'idle', t = '1', lod = '0') => sheet(p, ids.split('/').flatMap((id, i) => yaws.split('/').map(q => ({ cam: [0, +y + 0.1, +d, 0, +y, 0], fov: 19, yaw: +q, label: id, play, t: +t, lod: +lod, look: { hair: 'shaved', topColor: COLS[i % 8], topColor2: '#1d1f24', bottomColor: '#3a4152', ...pairs(extra), [slot]: id } }))), Math.max(yaws.split('/').length, Math.min(6, ids.split('/').length * yaws.split('/').length)), +w, +h),
  /** move name:t/t[:side[:id]] ...: like anim, but close enough to judge cloth. */
  move: (p, ...rows) => p.evaluate(([r]) => window.view.anim(r, 460, 560), [rows.map(r => { const [name, ticks, side, id] = r.split(':'); return { name, ticks: ticks.split('/').map(Number), dist: 3.6, ...(side ? { side: +side } : {}), ...(id ? { id } : {}) }; })]),
  /** matrix body play t yaw: every top over every bottom, in loud colours that show any poke-through. */
  matrix: (p, body = 'athletic', play = 'idle', t = '1', yaw = '0.5', w = '120') => sheet(p, ['tee', 'oversize', 'jersey', 'longsleeve', 'singlet', 'hoodie', 'crophoodie', 'bomber', 'puffer', 'swanny', 'track', 'hivis'].flatMap(top => ['shorts', 'stubbies', 'longshorts', 'joggers', 'track', 'jeans', 'cargo', 'leggings'].map(bottom => ({ cam: [0, 0.95, 4.2, 0, 0.8, 0], fov: 22, yaw: +yaw, play, t: +t, label: top[0] + top[1] + top[2] + '/' + bottom.slice(0, 5), look: { body, hair: 'shaved', top, bottom, topColor: '#f3efe4', topColor2: '#2c6fd1', bottomColor: '#1fae4a', socks: 'crew', shoes: 'runner' } }))), 16, +w, Math.round(+w * 1.8)),
  /** people ids yaws play t [kit]: roster faces full length. */
  people: (p, ids, yaws = '0.4', play = 'idle', t = '1', kit = '', w = '300', h = '600', lod = '0') => sheet(p, ids.split('/').flatMap(id => yaws.split('/').map(q => ({ cam: [0, 1.1, 5.6, 0, 0.93, 0], fov: 21, yaw: +q, id, play, t: +t, lod: +lod, ...(kit ? { kit: { ...KIT, pattern: kit }, look: { useKit: true } } : {}) }))), yaws.split('/').length > 1 ? yaws.split('/').length * Math.max(1, Math.floor(8 / yaws.split('/').length)) : 8, +w, +h),
};
