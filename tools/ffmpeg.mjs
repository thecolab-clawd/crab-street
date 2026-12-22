// Finds ffmpeg for the few tools that make video, audio and contact sheets. It is a big download and nothing else needs it, so it is not installed with the rest.
import { spawnSync } from 'node:child_process';
const runs = f => !!f && spawnSync(f, ['-version'], { stdio: 'ignore' }).status === 0;
/** A path that works: $FFMPEG, then the ffmpeg-static package if somebody added it, then whatever the system has. Ends the program with instructions otherwise. */
export async function findFfmpeg() {
  for (const f of [process.env.FFMPEG, await import('ffmpeg-static').then(m => m.default, () => ''), 'ffmpeg']) if (runs(f)) return f;
  console.error('This tool needs ffmpeg. Any one of these will do:\n  install it with your package manager\n  npm install --no-save ffmpeg-static\n  set FFMPEG to the path of one you have'); process.exit(1);
}
