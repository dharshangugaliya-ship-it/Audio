import type {
  UpdateActionResult,
  UpdateStatusSnapshot,
} from './desktopTypes.ts';
import {
  createInitialUpdateStatus,
  formatUpdaterError,
  isNewerVersion,
  sanitizeReleaseNotes,
  transitionUpdateStatus,
  UPDATE_CHECK_INITIAL_DELAY_MS,
  UPDATE_CHECK_INTERVAL_MS,
} from './updateState.ts';

export interface UpdaterProgressInfo {
  percent: number;
  bytesPerSecond: number;
  transferred: number;
  total: number;
}

export interface UpdaterReleaseInfo {
  version: string;
  releaseName?: string | null;
  releaseNotes?: unknown;
}

export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowPrerelease: boolean;
  on(event: 'checking-for-update', listener: () => void): unknown;
  on(event: 'update-available', listener: (info: UpdaterReleaseInfo) => void): unknown;
  on(event: 'update-not-available', listener: (info: UpdaterReleaseInfo) => void): unknown;
  on(event: 'download-progress', listener: (progress: UpdaterProgressInfo) => void): unknown;
  on(event: 'update-downloaded', listener: (info: UpdaterReleaseInfo) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface DesktopUpdateController {
  getStatus(): UpdateStatusSnapshot;
  startScheduling(): void;
  checkForUpdates(options?: { manual?: boolean }): Promise<UpdateActionResult>;
  downloadUpdate(): Promise<UpdateActionResult>;
  dismissUpdate(): UpdateActionResult;
  quitAndInstall(): Promise<UpdateActionResult>;
  dispose(): void;
}

export function createDesktopUpdateController(options: {
  currentVersion: string;
  isPackaged: boolean;
  platform?: NodeJS.Platform;
  loadAutoUpdater: () => AutoUpdaterLike;
  onStatusChange: (snapshot: UpdateStatusSnapshot) => void;
  onNotifyUser?: (title: string, body: string) => void;
  onBeforeInstall?: () => Promise<void> | void;
  initialDelayMs?: number;
  intervalMs?: number;
}): DesktopUpdateController {
  const platform = options.platform ?? process.platform;
  const supported = options.isPackaged && platform === 'win32';
  const unsupportedReason = !options.isPackaged
    ? 'Automatic updates are active in installed Windows builds.'
    : platform !== 'win32'
      ? 'Automatic updates are currently configured for Windows x64.'
      : null;

  let status: UpdateStatusSnapshot = createInitialUpdateStatus({
    currentVersion: options.currentVersion,
    supported,
    unsupportedReason,
  });

  let updater: AutoUpdaterLike | null = null;
  let listenersBound = false;
  let checkInFlight = false;
  let downloadInFlight = false;
  let initialTimer: ReturnType<typeof setTimeout> | null = null;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  let lastCheckWasManual = false;

  function emit(next: UpdateStatusSnapshot): void {
    status = next;
    options.onStatusChange({ ...status });
  }

  function ensureUpdater(): AutoUpdaterLike | null {
    if (!supported) {
      return null;
    }
    if (updater) {
      return updater;
    }
    updater = options.loadAutoUpdater();
    // Users explicitly choose when to download and restart so AUDIO never interrupts active work.
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;

    if (!listenersBound) {
      listenersBound = true;

      updater.on('checking-for-update', () => {
        emit(
          transitionUpdateStatus(status, {
            state: 'checking',
            errorMessage: null,
          })
        );
      });

      updater.on('update-available', (info) => {
        const version = typeof info?.version === 'string' ? info.version.trim() : '';
        if (!version || !isNewerVersion(version, options.currentVersion)) {
          emit(
            transitionUpdateStatus(status, {
              state: 'up-to-date',
              availableVersion: null,
              releaseName: null,
              releaseNotes: null,
              lastCheckedAt: new Date().toISOString(),
              errorMessage: null,
            })
          );
          return;
        }

        const releaseNotes = sanitizeReleaseNotes(info.releaseNotes);
        const releaseName =
          typeof info.releaseName === 'string' && info.releaseName.trim()
            ? info.releaseName.trim()
            : `AUDIO v${version}`;

        const wasDismissed = status.dismissedVersion === version;
        emit(
          transitionUpdateStatus(status, {
            state: 'available',
            availableVersion: version,
            releaseName,
            releaseNotes,
            downloadPercent: 0,
            bytesPerSecond: 0,
            transferredBytes: 0,
            totalBytes: 0,
            lastCheckedAt: new Date().toISOString(),
            errorMessage: null,
          })
        );

        if (!wasDismissed && !lastCheckWasManual) {
          options.onNotifyUser?.(
            `AUDIO v${version} is available`,
            'Open Settings or click Download update when you are ready.'
          );
        }
      });

      updater.on('update-not-available', () => {
        emit(
          transitionUpdateStatus(status, {
            state: 'up-to-date',
            availableVersion: null,
            releaseName: null,
            releaseNotes: null,
            lastCheckedAt: new Date().toISOString(),
            errorMessage: null,
          })
        );
      });

      updater.on('download-progress', (progress) => {
        const rawPercent = typeof progress?.percent === 'number' ? progress.percent : 0;
        const clampedPercent = Math.max(0, Math.min(100, Math.round(rawPercent)));
        emit(
          transitionUpdateStatus(status, {
            state: 'downloading',
            downloadPercent: clampedPercent,
            bytesPerSecond: Math.max(0, Math.round(progress?.bytesPerSecond ?? 0)),
            transferredBytes: Math.max(0, Math.round(progress?.transferred ?? 0)),
            totalBytes: Math.max(0, Math.round(progress?.total ?? 0)),
            errorMessage: null,
          })
        );
      });

      updater.on('update-downloaded', (info) => {
        downloadInFlight = false;
        const version =
          typeof info?.version === 'string' && info.version.trim()
            ? info.version.trim()
            : status.availableVersion;

        emit(
          transitionUpdateStatus(status, {
            state: 'downloaded',
            availableVersion: version,
            downloadPercent: 100,
            dismissedVersion: null,
            errorMessage: null,
          })
        );

        options.onNotifyUser?.(
          version ? `AUDIO v${version} is ready` : 'AUDIO update is ready',
          'Restart AUDIO whenever you are ready to finish installing.'
        );
      });

      updater.on('error', (error) => {
        checkInFlight = false;
        downloadInFlight = false;
        emit(
          transitionUpdateStatus(status, {
            state: 'error',
            lastCheckedAt: new Date().toISOString(),
            errorMessage: formatUpdaterError(error),
          })
        );
      });
    }

    return updater;
  }

  async function checkForUpdates(
    checkOptions: { manual?: boolean } = {}
  ): Promise<UpdateActionResult> {
    if (!supported) {
      return {
        ok: false,
        status: { ...status },
        error: status.unsupportedReason ?? 'Updates are unavailable in this environment.',
      };
    }

    if (checkInFlight || downloadInFlight || status.state === 'downloaded') {
      return { ok: true, status: { ...status } };
    }

    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: 'Updater could not be initialized.' };
    }

    lastCheckWasManual = Boolean(checkOptions.manual);
    checkInFlight = true;
    emit(
      transitionUpdateStatus(status, {
        state: 'checking',
        errorMessage: null,
      })
    );

    try {
      await activeUpdater.checkForUpdates();
      return { ok: status.state !== 'error', status: { ...status } };
    } catch (error) {
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: 'error',
          lastCheckedAt: new Date().toISOString(),
          errorMessage: message,
        })
      );
      return { ok: false, status: { ...status }, error: message };
    } finally {
      checkInFlight = false;
    }
  }

  async function downloadUpdate(): Promise<UpdateActionResult> {
    if (!supported) {
      return {
        ok: false,
        status: { ...status },
        error: status.unsupportedReason ?? 'Updates are unavailable in this environment.',
      };
    }

    if (!status.availableVersion) {
      return {
        ok: false,
        status: { ...status },
        error: 'No newer update is currently available to download.',
      };
    }

    if (downloadInFlight || status.state === 'downloaded') {
      return { ok: true, status: { ...status } };
    }

    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: 'Updater could not be initialized.' };
    }

    downloadInFlight = true;
    emit(
      transitionUpdateStatus(status, {
        state: 'downloading',
        downloadPercent: 0,
        errorMessage: null,
      })
    );

    try {
      await activeUpdater.downloadUpdate();
      return { ok: true, status: { ...status } };
    } catch (error) {
      downloadInFlight = false;
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: 'error',
          errorMessage: message,
        })
      );
      return { ok: false, status: { ...status }, error: message };
    }
  }

  function dismissUpdate(): UpdateActionResult {
    if (!status.availableVersion) {
      return { ok: true, status: { ...status } };
    }
    emit(
      transitionUpdateStatus(status, {
        dismissedVersion: status.availableVersion,
      })
    );
    return { ok: true, status: { ...status } };
  }

  async function quitAndInstall(): Promise<UpdateActionResult> {
    if (!supported || status.state !== 'downloaded') {
      return {
        ok: false,
        status: { ...status },
        error: 'Download an update before restarting to install it.',
      };
    }

    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: 'Updater could not be initialized.' };
    }

    try {
      await options.onBeforeInstall?.();
      activeUpdater.quitAndInstall(false, true);
      return { ok: true, status: { ...status } };
    } catch (error) {
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: 'error',
          errorMessage: message,
        })
      );
      return { ok: false, status: { ...status }, error: message };
    }
  }

  function startScheduling(): void {
    if (!supported || initialTimer || periodicTimer) {
      return;
    }

    const initialDelay = options.initialDelayMs ?? UPDATE_CHECK_INITIAL_DELAY_MS;
    const interval = options.intervalMs ?? UPDATE_CHECK_INTERVAL_MS;

    initialTimer = setTimeout(() => {
      initialTimer = null;
      void checkForUpdates({ manual: false });
    }, initialDelay);

    periodicTimer = setInterval(() => {
      void checkForUpdates({ manual: false });
    }, interval);
  }

  function dispose(): void {
    if (initialTimer) {
      clearTimeout(initialTimer);
      initialTimer = null;
    }
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
  }

  return {
    getStatus: () => ({ ...status }),
    startScheduling,
    checkForUpdates,
    downloadUpdate,
    dismissUpdate,
    quitAndInstall,
    dispose,
  };
}
