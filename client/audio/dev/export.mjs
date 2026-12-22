// Renders every track and effect in Chrome through the shipping code path and writes WAVs: node client/audio/dev/chrome.mjs client/audio/dev/export.mjs [ids]
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { findFfmpeg } from '../../../tools/ffmpeg.mjs'; const ffmpeg = await findFfmpeg();
export default async (p, ids) => {
  const O = 'shots/audio', all = ['menu', 'krd', 'bluff', 'mill', 'dnb', 'dairy', 'party', 'golden'];
  for (const lite of [false, true]) for (const id of ids.length ? ids : all) { const r = await p.evaluate(([i, l]) => globalThis.A.track(i, l), [id, lite]); console.log(`${id} ${lite ? 'phone' : 'desktop'}: rendered in ${(r.wall / 1000).toFixed(1)} s, stereo cache ${(r.bytes / 1e6).toFixed(1)} MB`); fs.writeFileSync(`${O}/${id}${lite ? '-phone' : ''}.wav`, Buffer.from(r.wav, 'base64')); if (!lite) execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', `${O}/${id}.wav`, '-b:a', '192k', `${O}/${id}.mp3`]); }
  fs.mkdirSync(O + '/sfx', { recursive: true }); if (!ids.length) for (const n of await p.evaluate(() => globalThis.A.SFX)) fs.writeFileSync(`${O}/sfx/${n}.wav`, Buffer.from((await p.evaluate(x => globalThis.A.sfx(x), n)).wav, 'base64'));
};
