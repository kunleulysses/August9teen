import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(process.argv[2] || 'build/core');
await mkdir(out, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ['FlappyJournal/server/consciousness-conversations.js'],
  outfile: resolve(out, 'core.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  banner: { js: 'import { createRequire as makeRequire } from "node:module"; const require = makeRequire(import.meta.url);' },
  logOverride: { 'import-is-undefined': 'error' }
});
await Promise.all([
  cp(resolve(root, 'FlappyJournal/server/prompts'), resolve(out, 'prompts'), { recursive: true }),
  cp(resolve(root, '.eslintrc-selfcoding.json'), resolve(out, '.eslintrc-selfcoding.json')),
  cp(new URL('./start.mjs', import.meta.url), resolve(out, 'start.mjs'))
]);
