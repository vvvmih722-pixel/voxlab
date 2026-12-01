#!/usr/bin/env node
/**
 * Web build. Produces a fully static site in public/:
 *   public/app.js            — bundled shell + engine + pitch/formant WASM
 *   public/worklets/*.js     — copied verbatim from the engine package
 *
 * Worklets are copied, not bundled: AudioWorklet modules must be standalone
 * classic scripts loaded by URL, and keeping them as files lets a strict CSP
 * serve them from 'self' instead of a blob: URL.
 */
import { build } from 'esbuild';
import { mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, 'public');
const workletSource = join(here, '../../packages/voice-engine/worklets');
const workletTarget = join(publicDir, 'worklets');

mkdirSync(workletTarget, { recursive: true });

const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + 'Z';

await build({
  entryPoints: [join(here, 'src/main.ts')],
  outfile: join(publicDir, 'app.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  sourcemap: true,
  legalComments: 'inline',
  define: { __BUILD_STAMP__: JSON.stringify(stamp) },
  logLevel: 'info',
});

let copied = 0;
for (const file of readdirSync(workletSource)) {
  if (!file.endsWith('.js')) continue;
  copyFileSync(join(workletSource, file), join(workletTarget, file));
  copied++;
}

console.log(`Web built: public/app.js + ${copied} worklet(s). Stamp ${stamp}`);
