// PROTOTYPE (#199): the made-up beginner of tests/shared/beginnerTypist, made
// runnable from node (bundled on the fly with the esbuild that ships with the
// repo's toolchain), tuned to a net speed. Each finger has its own pace, word
// starts are slower, there are pauses to look, and now and then a wrong key.
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const pnpm = join(root, 'node_modules/.pnpm');
const esbuildDir = readdirSync(pnpm).find((d) => d.startsWith('esbuild@'));
const esbuild = createRequire(join(pnpm, esbuildDir, 'node_modules/esbuild/package.json'))('esbuild');
const outfile = join(here, 'cache', 'beginnerTypist.bundle.mjs');
await esbuild.build({
  entryPoints: [join(root, 'tests/shared/beginnerTypist.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'error',
});
const { beginnerPresses } = await import(pathToFileURL(outfile).href);

/** The presses of a beginner typing `text` at about `wpm` net: [{ key, ms }]. */
export function beginner(text, seed = 3, wpm = 13.5) {
  let pace = 1.4;
  let presses = [];
  for (let k = 0; k < 8; k++) {
    presses = beginnerPresses(text, seed, { pace, miss: 1 });
    const ms = presses.reduce((a, p) => a + (p.steps * 1000) / 60, 0);
    const wrong = presses.length - text.length;
    const net = (text.length - wrong) / 5 / (ms / 60000);
    pace *= net / wpm;
  }
  return presses.map((p) => {
    if (p.shift && p.shift !== 'none') throw new Error(`a shifted key in the text: ${p.key}`);
    return { key: p.key, ms: (p.steps * 1000) / 60 };
  });
}

/** Seconds and wrong keys of a typed text, for the script's planning. */
export function plan(text, seed = 3, wpm = 13.5) {
  const p = beginner(text, seed, wpm);
  return { seconds: p.reduce((a, x) => a + x.ms, 0) / 1000, wrong: p.length - text.length, keys: p.length };
}
