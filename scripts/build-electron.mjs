import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(process.cwd(), 'dist-electron');

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Bundle Electron main process + embedded Express backend into CommonJS.
  // Keep npm packages external so electron-builder packages production deps cleanly.
  await build({
    entryPoints: ['electron/main.ts'],
    outfile: 'dist-electron/main.cjs',
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    packages: 'external',
    external: ['electron', 'vite'],
    sourcemap: true,
    logLevel: 'info',
  });

  // Bundle preload script as a self-contained CommonJS file compatible with sandbox: true.
  await build({
    entryPoints: ['electron/preload.ts'],
    outfile: 'dist-electron/preload.cjs',
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['electron'],
    sourcemap: true,
    logLevel: 'info',
  });

  console.log('Built Electron bundles: dist-electron/main.cjs, dist-electron/preload.cjs');
}

run().catch((err) => {
  console.error('Failed to build Electron bundles:', err);
  process.exit(1);
});
