// Contact sheet: node client/ui/dev/sheet.mjs out.png cols width a.png b.png ...
import { findFfmpeg } from '../../../tools/ffmpeg.mjs'; import { spawnSync } from 'node:child_process'; const ff = await findFfmpeg();
const [out, cols, w, ...f] = process.argv.slice(2), n = f.length, c = +cols; const inp = f.flatMap(x => ['-i', x]);
const lay = f.map((_, i) => `${i % c ? Array.from({ length: i % c }, (_, k) => 'w' + k).join('+') : 0}_${(i / c | 0) ? Array.from({ length: i / c | 0 }, (_, k) => 'h' + k * c).join('+') : 0}`).join('|');
const r = spawnSync(ff, ['-y', '-loglevel', 'error', ...inp, '-filter_complex', f.map((_, i) => `[${i}]scale=${w}:-2[v${i}]`).join(';') + ';' + f.map((_, i) => `[v${i}]`).join('') + (n > 1 ? `xstack=inputs=${n}:layout=${lay}:fill=black` : 'null'), '-frames:v', '1', out], { stdio: 'inherit' }); process.exit(r.status);
