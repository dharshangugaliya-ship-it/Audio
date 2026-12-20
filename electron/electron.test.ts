import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  clearRuntimeProviderKey,
  getActiveProviderKey,
  registerCredentialPersistence,
  setRuntimeProviderKey,
} from '../server/providerStore.ts';
import { createDesktopCredentialVault } from './credentialVault.ts';
import { DEFAULT_GLOBAL_SHORTCUT } from './desktopTypes.ts';
import {
  isTrustedSenderUrl,
  validateModePayload,
  validateNotificationPayload,
  validateSettingsPatchPayload,
} from './ipcValidation.ts';
import {
  formatAcceleratorForWindows,
  sanitizePersistedShortcut,
  validateAndNormalizeShortcut,
} from './shortcutUtils.ts';
import {
  computeDefaultBoundsForMode,
  resolveRestorableBounds,
  sanitizePersistedState,
} from './windowState.ts';

test('shortcutUtils normalizes valid Windows shortcuts and formats them cleanly', () => {
  const defaultCheck = validateAndNormalizeShortcut('Ctrl + Shift + Space');
  assert.equal(defaultCheck.valid, true);
  assert.equal(defaultCheck.accelerator, DEFAULT_GLOBAL_SHORTCUT);
  assert.equal(defaultCheck.displayLabel, 'Ctrl + Shift + Space');

  const altCheck = validateAndNormalizeShortcut('alt+k');
  assert.equal(altCheck.valid, true);
  assert.equal(altCheck.accelerator, 'Alt+K');
  assert.equal(altCheck.displayLabel, 'Alt + K');

  const fnCheck = validateAndNormalizeShortcut('Shift+F8');
  assert.equal(fnCheck.valid, true);
  assert.equal(fnCheck.accelerator, 'Shift+F8');
  assert.equal(formatAcceleratorForWindows('CommandOrControl+Alt+A'), 'Ctrl + Alt + A');
});

test('shortcutUtils rejects reserved, unmodified, or typing-conflicting shortcuts', () => {
  assert.equal(validateAndNormalizeShortcut('Space').valid, false);
  assert.equal(validateAndNormalizeShortcut('Alt+F4').valid, false);
  assert.equal(validateAndNormalizeShortcut('Ctrl+C').valid, false);
  assert.equal(validateAndNormalizeShortcut('Ctrl+Alt+Delete').valid, false);
  assert.equal(validateAndNormalizeShortcut('Win+L').valid, false);
  assert.equal(validateAndNormalizeShortcut('Shift+A').valid, false);
  assert.equal(validateAndNormalizeShortcut('Ctrl+UnknownKey').valid, false);
  assert.equal(sanitizePersistedShortcut('Alt+F4'), DEFAULT_GLOBAL_SHORTCUT);
});

test('windowState resolves defaults, clamps to work area, and recovers from disconnected monitors', () => {
  const primary = { x: 0, y: 0, width: 1920, height: 1040 };
  const secondary = { x: 1920, y: 0, width: 1920, height: 1040 };

  const compactDefault = computeDefaultBoundsForMode('compact', primary);
  assert.equal(compactDefault.width, 632);
  assert.ok(compactDefault.x > 0 && compactDefault.y > 0);

  const savedOnSecondary = { x: 2100, y: 120, width: 1000, height: 700 };
  const restoredSecondary = resolveRestorableBounds(
    savedOnSecondary,
    'expanded',
    [primary, secondary],
    primary
  );
  assert.deepEqual(restoredSecondary, savedOnSecondary);

  // If secondary monitor is disconnected, fall back cleanly to primary work area.
  const recovered = resolveRestorableBounds(savedOnSecondary, 'expanded', [primary], primary);
  assert.ok(recovered.x >= primary.x && recovered.x + recovered.width <= primary.width);
  assert.ok(recovered.y >= primary.y && recovered.y + recovered.height <= primary.height);
});

test('windowState sanitizes corrupted persisted desktop state safely', () => {
  const sanitized = sanitizePersistedState({
    lastMode: 'bogus',
    settings: {
      alwaysOnTop: 'yes',
      globalShortcut: 'Alt+F4',
      launchOnStartup: true,
    },
    bounds: {
      compact: { x: NaN, y: 10, width: 500, height: 200 },
      expanded: { x: 40, y: 40, width: 1100, height: 720 },
    },
  });

  assert.equal(sanitized.lastMode, 'compact');
  assert.equal(sanitized.settings.alwaysOnTop, true);
  assert.equal(sanitized.settings.globalShortcut, DEFAULT_GLOBAL_SHORTCUT);
  assert.equal(sanitized.settings.launchOnStartup, true);
  assert.equal(sanitized.bounds.compact, null);
  assert.deepEqual(sanitized.bounds.expanded, { x: 40, y: 40, width: 1100, height: 720 });
});

test('ipcValidation enforces trusted origins and rejects invalid IPC payloads', () => {
  const allowed = ['http://127.0.0.1:41234'];
  assert.equal(isTrustedSenderUrl('http://127.0.0.1:41234/', allowed), true);
  assert.equal(isTrustedSenderUrl('http://127.0.0.1:41234/settings', allowed), true);
  assert.equal(isTrustedSenderUrl('https://evil.example.com/', allowed), false);
  assert.equal(isTrustedSenderUrl('file:///C:/Windows/System32', allowed), false);
  assert.equal(isTrustedSenderUrl(undefined, allowed), false);

  assert.equal(validateModePayload('compact').ok, true);
  assert.equal(validateModePayload('fullscreen').ok, false);

  const validPatch = validateSettingsPatchPayload({
    alwaysOnTop: false,
    globalShortcut: 'Ctrl+Alt+Space',
    launchOnStartup: false,
  });
  assert.equal(validPatch.ok, true);
  if (validPatch.ok) {
    assert.equal(validPatch.value.globalShortcut, 'CommandOrControl+Alt+Space');
  }

  assert.equal(validateSettingsPatchPayload({ arbitraryPath: 'C:\\secret' }).ok, false);
  assert.equal(validateSettingsPatchPayload({ alwaysOnTop: 'true' }).ok, false);
  assert.equal(validateSettingsPatchPayload({ globalShortcut: 'Ctrl+C' }).ok, false);

  const cleanNotification = validateNotificationPayload({
    title: 'AUDIO\u0007 · Gemini',
    body: '  Answer\nready  ',
  });
  assert.equal(cleanNotification.ok, true);
  if (cleanNotification.ok) {
    assert.equal(cleanNotification.value.title, 'AUDIO · Gemini');
    assert.equal(cleanNotification.value.body, 'Answer ready');
  }
  assert.equal(validateNotificationPayload({ title: '', body: 'ok' }).ok, false);
});

test('credentialVault encrypts keys atomically and never writes plaintext when unavailable', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-vault-test-'));
  const vaultFilePath = path.join(tmpDir, 'credentials.vault.json');

  try {
    const mockEncryption = {
      isAvailable: () => true,
      encrypt: (text: string) => Buffer.from(Buffer.from(text, 'utf-8').toString('base64'), 'utf-8'),
      decrypt: (buf: Buffer) => Buffer.from(buf.toString('utf-8'), 'base64').toString('utf-8'),
    };

    const vault = createDesktopCredentialVault({ vaultFilePath, encryption: mockEncryption });
    assert.equal(vault.getStorageMode(), 'os-encrypted');

    const secret = 'sk-test-vault-secret-9876';
    vault.setKey('openai', secret);

    const diskText = fs.readFileSync(vaultFilePath, 'utf-8');
    assert.equal(diskText.includes(secret), false);

    assert.deepEqual(vault.loadAll(), { openai: secret });

    vault.deleteKey('openai');
    assert.deepEqual(vault.loadAll(), {});

    // When OS encryption is unavailable, nothing is persisted to disk.
    const memoryOnlyPath = path.join(tmpDir, 'unencrypted.vault.json');
    const unavailableVault = createDesktopCredentialVault({
      vaultFilePath: memoryOnlyPath,
      encryption: {
        isAvailable: () => false,
        encrypt: () => {
          throw new Error('Should not encrypt');
        },
        decrypt: () => {
          throw new Error('Should not decrypt');
        },
      },
    });
    assert.equal(unavailableVault.getStorageMode(), 'session-memory');
    unavailableVault.setKey('anthropic', 'sk-ant-never-written-1234');
    assert.equal(fs.existsSync(memoryOnlyPath), false);
    assert.deepEqual(unavailableVault.loadAll(), {});
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('providerStore mirrors runtime keys through registered persistence adapter', () => {
  const saved = new Map<string, string>();
  registerCredentialPersistence({
    saveKey: (providerId, apiKey) => {
      saved.set(providerId, apiKey);
    },
    deleteKey: (providerId) => {
      saved.delete(providerId);
    },
  });

  try {
    setRuntimeProviderKey('google', 'AIza-hydrated-key-4321', { skipPersistence: true });
    assert.equal(saved.has('google'), false);
    assert.equal(getActiveProviderKey('google').source, 'runtime');

    setRuntimeProviderKey('xai', 'xai-persisted-key-8765');
    assert.equal(saved.get('xai'), 'xai-persisted-key-8765');

    clearRuntimeProviderKey('xai');
    assert.equal(saved.has('xai'), false);
  } finally {
    clearRuntimeProviderKey('google', { skipPersistence: true });
    clearRuntimeProviderKey('xai', { skipPersistence: true });
    registerCredentialPersistence(null);
  }
});

test('startAudioServer binds loopback ephemeral port, serves /api/health, blocks cross-origin requests, and closes cleanly', async () => {
  const { startAudioServer } = await import('../server.ts');
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-dist-test-'));
  fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><html><body>AUDIO</body></html>');

  const running = await startAudioServer({
    host: '127.0.0.1',
    port: 0,
    isProduction: true,
    staticDir: tmpDist,
    restrictToLoopback: true,
    requireStaticDir: true,
  });

  try {
    assert.ok(running.port > 0);
    const baseUrl = `http://127.0.0.1:${running.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; mode: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.mode, 'production');

    // Cross-origin request must be blocked in embedded desktop mode.
    const crossOriginRes = await fetch(`${baseUrl}/api/providers`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(crossOriginRes.status, 403);

    // Invalid key string must not overwrite an existing valid runtime key.
    setRuntimeProviderKey('openai', 'sk-existing-valid-key-5555', { skipPersistence: true });
    const badKeyRes = await fetch(`${baseUrl}/api/providers/openai/key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: 'short' }),
    });
    assert.equal(badKeyRes.status, 400);
    assert.equal(getActiveProviderKey('openai').apiKey, 'sk-existing-valid-key-5555');
    clearRuntimeProviderKey('openai', { skipPersistence: true });

    // Static index should be served from staticDir.
    const indexRes = await fetch(`${baseUrl}/`);
    assert.equal(indexRes.status, 200);
    const html = await indexRes.text();
    assert.ok(html.includes('AUDIO'));
  } finally {
    await running.close();
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});

test('startAudioServer fails fast when requireStaticDir is true and dist/index.html is missing', async () => {
  const { startAudioServer } = await import('../server.ts');
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-missing-dist-'));
  try {
    await assert.rejects(
      () =>
        startAudioServer({
          host: '127.0.0.1',
          port: 0,
          isProduction: true,
          staticDir: emptyDir,
          restrictToLoopback: true,
          requireStaticDir: true,
        }),
      /Missing production frontend assets/
    );
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});
