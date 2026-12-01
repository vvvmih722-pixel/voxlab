#!/usr/bin/env node
/**
 * Vercel build path — produces the identical static site as `npm run build`,
 * but without needing any package.json in the uploaded file set.
 *
 * WHY THIS EXISTS
 * ---------------
 * The Vercel connector used to create this deployment uploads files as inline
 * strings, and it JSON-parses any string that looks like JSON — so a
 * package.json arrives as an object and the API rejects it. Prefixing a UTF-8
 * BOM stops that coercion (npm and esbuild both tolerate a BOM), but Vercel's
 * own pre-build framework detector reads package.json with a strict JSON.parse
 * and rejects the BOM. There is no encoding of package.json that satisfies
 * both.
 *
 * So this path uploads no package.json at all:
 *   install: npm install --no-save esbuild@0.28.2 signalsmith-stretch@1.3.2
 *   build:   node scripts/vercel-build.mjs
 *   output:  apps/web/public
 *
 * The engine is resolved straight from TypeScript source via an esbuild alias
 * instead of through npm workspaces. Same sources, same bundle, same output.
 * Once the repo is connected to Vercel over Git, the normal `npm run build`
 * path is used instead and this script is only a fallback.
 */
import { build } from 'esbuild';
import { mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const publicDir = join(root, 'apps/web/public');
const workletSource = join(root, 'packages/voice-engine/worklets');
const workletTarget = join(publicDir, 'worklets');

mkdirSync(workletTarget, { recursive: true });

const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + 'Z';

await build({
  entryPoints: [join(root, 'apps/web/src/main.ts')],
  outfile: join(publicDir, 'app.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  sourcemap: true,
  legalComments: 'inline',
  define: { __BUILD_STAMP__: JSON.stringify(stamp) },
  // Resolve the shared engine from source rather than via workspace linking.
  alias: {
    '@voxlab/voice-engine': join(root, 'packages/voice-engine/src/index.ts'),
  },
  logLevel: 'info',
});

let copied = 0;
for (const file of readdirSync(workletSource)) {
  if (!file.endsWith('.js')) continue;
  copyFileSync(join(workletSource, file), join(workletTarget, file));
  copied++;
}

console.log(`Vercel build: public/app.js + ${copied} worklet(s). Stamp ${stamp}`);
