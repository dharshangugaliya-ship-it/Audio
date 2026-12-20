import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  compareSemver,
  createInitialUpdateStatus,
  formatUpdaterError,
  isNewerVersion,
  parseSemver,
  sanitizeReleaseNotes,
  tagMatchesPackageVersion,
  transitionUpdateStatus,
} from './updateState.ts';
import {
  createDesktopUpdateController,
  type AutoUpdaterLike,
  type UpdaterProgressInfo,
  type UpdaterReleaseInfo,
} from './updater.ts';
import type { UpdateStatusSnapshot } from './desktopTypes.ts';

class MockAutoUpdater extends EventEmitter implements AutoUpdaterLike {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  allowPrerelease = true;

  checkCalls = 0;
  downloadCalls = 0;
  installCalls: Array<{ isSilent?: boolean; isForceRunAfter?: boolean }> = [];

  onCheck: (() => Promise<void> | void) | null = null;
  onDownload: (() => Promise<void> | void) | null = null;
  onInstall: (() => void) | null = null;

  async checkForUpdates(): Promise<void> {
    this.checkCalls += 1;
    await this.onCheck?.();
  }

  async downloadUpdate(): Promise<void> {
    this.downloadCalls += 1;
    await this.onDownload?.();
  }

  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void {
    this.installCalls.push({ isSilent, isForceRunAfter });
    this.onInstall?.();
  }

  emitChecking(): void {
    this.emit('checking-for-update');
  }

  emitAvailable(info: UpdaterReleaseInfo): void {
    this.emit('update-available', info);
  }

  emitNotAvailable(info: UpdaterReleaseInfo): void {
    this.emit('update-not-available', info);
  }

  emitProgress(progress: UpdaterProgressInfo): void {
    this.emit('download-progress', progress);
  }

  emitDownloaded(info: UpdaterReleaseInfo): void {
    this.emit('update-downloaded', info);
  }

  emitError(error: Error): void {
    this.emit('error', error);
  }
}

test('semver parsing, comparison, and tag matching', () => {
  assert.deepEqual(parseSemver('v1.2.3'), {
    major: 1,
    minor: 2,
    patch: 3,
    prerelease: null,
  });
  assert.deepEqual(parseSemver('0.2.0-beta.1'), {
    major: 0,
    minor: 2,
    patch: 0,
    prerelease: 'beta.1',
  });
  assert.equal(parseSemver('not-a-version'), null);

  assert.equal(compareSemver('0.2.0', '0.1.9'), 1);
  assert.equal(compareSemver('0.1.0', '0.1.0'), 0);
  assert.equal(compareSemver('0.1.0-beta.1', '0.1.0'), -1);
  assert.equal(isNewerVersion('0.2.0', '0.1.0'), true);
  assert.equal(isNewerVersion('0.1.0', '0.1.0'), false);
  assert.equal(isNewerVersion('0.0.9', '0.1.0'), false);

  assert.equal(tagMatchesPackageVersion('v0.2.0', '0.2.0'), true);
  assert.equal(tagMatchesPackageVersion('v0.3.0', '0.2.0'), false);
  assert.equal(tagMatchesPackageVersion('release-0.2.0', '0.2.0'), false);
});

test('sanitizeReleaseNotes strips HTML, scripts, and control characters', () => {
  const raw = [
    '<script>alert("xss")</script>',
    '<style>body{display:none}</style>',
    '<h3>Highlights</h3><ul><li>Faster &amp; cleaner</li><li>Fixed &lt;tray&gt; icon</li></ul>',
    'Control\u0000chars\u0007removed',
  ].join('\n');

  const sanitized = sanitizeReleaseNotes(raw);
  assert.ok(sanitized);
  assert.equal(sanitized.includes('<script>'), false);
  assert.equal(sanitized.includes('alert("xss")'), false);
  assert.equal(sanitized.includes('display:none'), false);
  assert.equal(sanitized.includes('<h3>'), false);
  assert.equal(sanitized.includes('Faster & cleaner'), true);
  assert.equal(sanitized.includes('Fixed <tray> icon'), true);
  assert.equal(sanitized.includes('\u0000'), false);

  const arrayNotes = sanitizeReleaseNotes([{ note: '<p>One</p>' }, '<b>Two</b>']);
  assert.equal(arrayNotes, 'One \n\n Two');

  const longNotes = sanitizeReleaseNotes('a'.repeat(1200));
  assert.ok(longNotes && longNotes.length <= 800 && longNotes.endsWith('…'));
  assert.equal(sanitizeReleaseNotes(''), null);
});

test('formatUpdaterError returns safe actionable messages without leaking stack traces', () => {
  assert.match(formatUpdaterError(new Error('getaddrinfo ENOTFOUND api.github.com')), /internet connection/i);
  assert.match(formatUpdaterError(new Error('Cannot find latest.yml in the latest release artifacts (404)')), /No published Windows release metadata/i);
  assert.match(formatUpdaterError(new Error('sha512 checksum mismatch, expected abc got def')), /checksum mismatch/i);
  assert.match(formatUpdaterError(new Error('Authenticode signature verification failed')), /signature/i);
  assert.match(formatUpdaterError(new Error('API rate limit exceeded (403)')), /rate-limited/i);
  assert.match(formatUpdaterError(new Error('Invalid YAML metadata')), /could not be read/i);
  assert.match(formatUpdaterError(new Error('secret-token-xyz')), /retry/i);
  assert.equal(formatUpdaterError(new Error('secret-token-xyz')).includes('secret-token-xyz'), false);
});

test('transitionUpdateStatus enforces download capability only when version is known', () => {
  const initial = createInitialUpdateStatus({ currentVersion: '0.1.0', supported: true });
  assert.equal(initial.canCheck, true);
  assert.equal(initial.canDownload, false);
  assert.equal(initial.canInstall, false);

  const errorNoVersion = transitionUpdateStatus(initial, {
    state: 'error',
    errorMessage: 'Offline',
  });
  assert.equal(errorNoVersion.canDownload, false);
  assert.equal(errorNoVersion.canCheck, true);

  const errorWithVersion = transitionUpdateStatus(initial, {
    state: 'error',
    availableVersion: '0.2.0',
    errorMessage: 'Download interrupted',
  });
  assert.equal(errorWithVersion.canDownload, true);
});

test('controller disables updater when unpackaged or non-Windows', async () => {
  let loaded = false;
  const controller = createDesktopUpdateController({
    currentVersion: '0.1.0',
    isPackaged: false,
    platform: 'win32',
    loadAutoUpdater: () => {
      loaded = true;
      return new MockAutoUpdater();
    },
    onStatusChange: () => {},
  });

  assert.equal(controller.getStatus().supported, false);
  assert.equal(controller.getStatus().canCheck, false);
  const res = await controller.checkForUpdates({ manual: true });
  assert.equal(res.ok, false);
  assert.equal(loaded, false);

  controller.dispose();

  const linuxController = createDesktopUpdateController({
    currentVersion: '0.1.0',
    isPackaged: true,
    platform: 'linux',
    loadAutoUpdater: () => new MockAutoUpdater(),
    onStatusChange: () => {},
  });
  assert.equal(linuxController.getStatus().supported, false);
  linuxController.dispose();
});

test('controller handles full update lifecycle, dismissal, notifications, and graceful install', async () => {
  const mock = new MockAutoUpdater();
  const states: UpdateStatusSnapshot[] = [];
  const notifications: Array<{ title: string; body: string }> = [];
  const callOrder: string[] = [];

  mock.onInstall = () => {
    callOrder.push('quitAndInstall');
  };

  const controller = createDesktopUpdateController({
    currentVersion: '0.1.0',
    isPackaged: true,
    platform: 'win32',
    loadAutoUpdater: () => mock,
    onStatusChange: (snapshot) => states.push(snapshot),
    onNotifyUser: (title, body) => notifications.push({ title, body }),
    onBeforeInstall: async () => {
      callOrder.push('beforeInstall');
    },
  });

  // 1. Auto check finds newer version
  mock.onCheck = () => {
    mock.emitChecking();
    mock.emitAvailable({
      version: '0.2.0',
      releaseName: 'AUDIO 0.2.0',
      releaseNotes: '<p>Improved desktop speed</p>',
    });
  };
  const checkResult = await controller.checkForUpdates({ manual: false });
  assert.equal(checkResult.ok, true);
  assert.equal(mock.autoDownload, false);
  assert.equal(mock.autoInstallOnAppQuit, false);
  assert.equal(mock.allowPrerelease, false);
  assert.equal(controller.getStatus().state, 'available');
  assert.equal(controller.getStatus().availableVersion, '0.2.0');
  assert.equal(controller.getStatus().releaseNotes, 'Improved desktop speed');
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].title, /0\.2\.0/);

  // 2. Dismiss "Remind me later" suppresses duplicate availability notification
  controller.dismissUpdate();
  assert.equal(controller.getStatus().dismissedVersion, '0.2.0');
  await controller.checkForUpdates({ manual: false });
  assert.equal(notifications.length, 1);

  // 3. Download emits clamped progress and completion notification
  mock.onDownload = () => {
    mock.emitProgress({ percent: 42.6, bytesPerSecond: 1024, transferred: 420, total: 1000 });
    mock.emitProgress({ percent: 120, bytesPerSecond: 2048, transferred: 1000, total: 1000 });
    mock.emitDownloaded({ version: '0.2.0' });
  };
  const downloadResult = await controller.downloadUpdate();
  assert.equal(downloadResult.ok, true);
  assert.equal(controller.getStatus().state, 'downloaded');
  assert.equal(controller.getStatus().downloadPercent, 100);
  assert.equal(controller.getStatus().dismissedVersion, null);
  assert.equal(controller.getStatus().canInstall, true);
  assert.equal(notifications.length, 2);
  assert.match(notifications[1].title, /ready/i);

  // 4. Cannot install unless downloaded already checked; here install cleans up before quitAndInstall
  const installResult = await controller.quitAndInstall();
  assert.equal(installResult.ok, true);
  assert.deepEqual(callOrder, ['beforeInstall', 'quitAndInstall']);
  assert.deepEqual(mock.installCalls, [{ isSilent: false, isForceRunAfter: true }]);

  assert.ok(states.some((s) => s.state === 'checking'));
  assert.ok(states.some((s) => s.state === 'downloading' && s.downloadPercent === 43));
  assert.ok(states.some((s) => s.state === 'downloaded'));

  controller.dispose();
});

test('controller treats same-or-older advertised version as up-to-date and handles errors safely', async () => {
  const mock = new MockAutoUpdater();
  const controller = createDesktopUpdateController({
    currentVersion: '0.2.0',
    isPackaged: true,
    platform: 'win32',
    loadAutoUpdater: () => mock,
    onStatusChange: () => {},
  });

  mock.onCheck = () => {
    mock.emitAvailable({ version: '0.1.5' });
  };
  const olderRes = await controller.checkForUpdates({ manual: true });
  assert.equal(olderRes.ok, true);
  assert.equal(controller.getStatus().state, 'up-to-date');

  mock.onCheck = () => {
    mock.emitError(new Error('ENOTFOUND github.com'));
  };
  const errRes = await controller.checkForUpdates({ manual: true });
  assert.equal(errRes.ok, false);
  assert.equal(controller.getStatus().state, 'error');
  assert.match(controller.getStatus().errorMessage ?? '', /internet connection/i);

  // Trying to install before download fails cleanly
  const prematureInstall = await controller.quitAndInstall();
  assert.equal(prematureInstall.ok, false);

  controller.dispose();
});
