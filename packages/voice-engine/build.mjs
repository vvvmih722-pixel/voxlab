#!/usr/bin/env node
/**
 * Engine build. Two bundles:
 *   dist/index.js — full engine, browser, signalsmith-stretch left external so
 *                   the consuming app bundles it exactly once.
 *   dist/core.js  — presets + WAV only, platform-neutral, importable in Node.
 */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'dist'), { recursive: true });

const shared = {
  bundle: true,
  format: 'esm',
  target: 'es2022',
  sourcemap: true,
  logLevel: 'info',
  legalComments: 'inline',
};

await build({
  ...shared,
  entryPoints: [join(here, 'src/index.ts')],
  outfile: join(here, 'dist/index.js'),
  platform: 'browser',
  external: ['signalsmith-stretch'],
});

await build({
  ...shared,
  entryPoints: [join(here, 'src/core.ts')],
  outfile: join(here, 'dist/core.js'),
  platform: 'neutral',
});

console.log('Engine built: dist/index.js, dist/core.js');
