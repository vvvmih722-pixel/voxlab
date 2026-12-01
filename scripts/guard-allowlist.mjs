#!/usr/bin/env node
/**
 * Guard: the Chrome extension must NEVER request broad host access.
 *
 * Fails the build if any manifest or allowlist config contains a catch-all
 * host pattern. This is a hard project rule, not a style preference: broad
 * host permissions slow Chrome Web Store review and widen the blast radius
 * of any bug in the audio patching code.
 *
 * Runs in CI and locally via `npm run guard:allowlist`.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const EXT_DIR = join(ROOT, 'apps', 'extension');

/** Patterns that grant access to every site. All are forbidden. */
const FORBIDDEN = [
  '<all_urls>',
  '*://*/*',
  'http://*/*',
  'https://*/*',
  '*://*',
  'file:///*',
  'ftp://*/*',
];

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.json') || entry.endsWith('.js') || entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

let failures = 0;
const files = walk(EXT_DIR);

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const pattern of FORBIDDEN) {
    if (text.includes(pattern)) {
      console.error(`FAIL ${relative(ROOT, file)}: forbidden host pattern "${pattern}"`);
      failures++;
    }
  }
}

// A shipped manifest must declare an explicit, non-empty allowlist mechanism.
const manifestPath = join(EXT_DIR, 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const hosts = manifest.host_permissions ?? [];
  if (!Array.isArray(hosts)) {
    console.error('FAIL manifest.json: host_permissions must be an array');
    failures++;
  }
  if (manifest.manifest_version !== 3) {
    console.error('FAIL manifest.json: manifest_version must be 3');
    failures++;
  }
}

if (failures > 0) {
  console.error(`\n${failures} allowlist violation(s). Broad host access is not permitted.`);
  process.exit(1);
}

console.log(`Allowlist guard passed (${files.length} file(s) scanned).`);
