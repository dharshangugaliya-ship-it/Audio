import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const electronBin = require('electron');

const port = Number(process.env.PORT) || 3000;
const rendererUrl = process.env.ELECTRON_RENDERER_URL || `http://127.0.0.1:${port}`;

// Start Electron pointed at the local dev server with strict loopback environment flags.
const child = spawn(String(electronBin), ['.'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    ELECTRON_RENDERER_URL: rendererUrl,
    AUDIO_START_EMBEDDED_SERVER: process.env.AUDIO_START_EMBEDDED_SERVER || '0',
  },
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});
