import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  safeStorage,
  screen,
  session,
  Tray,
  type IpcMainInvokeEvent,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { startAudioServer, type RunningAudioServer } from '../server.ts';
import {
  registerCredentialPersistence,
  setRuntimeProviderKey,
} from '../server/providerStore.ts';
import { createDesktopCredentialVault, type DesktopCredentialVault } from './credentialVault.ts';
import {
  DEFAULT_GLOBAL_SHORTCUT,
  IPC_CHANNELS,
  type DesktopMode,
  type DesktopPersistedState,
  type DesktopSettings,
  type DesktopSettingsUpdateResult,
  type DesktopShortcutStatus,
  type DesktopStatusSnapshot,
} from './desktopTypes.ts';
import {
  isTrustedSenderUrl,
  validateModePayload,
  validateNotificationPayload,
  validateSettingsPatchPayload,
} from './ipcValidation.ts';
import {
  formatAcceleratorForWindows,
  validateAndNormalizeShortcut,
} from './shortcutUtils.ts';
import {
  createDesktopUpdateController,
  type AutoUpdaterLike,
  type DesktopUpdateController,
} from './updater.ts';
import { createInitialUpdateStatus } from './updateState.ts';
import {
  createDefaultPersistedState,
  MODE_WINDOW_SPECS,
  resolveRestorableBounds,
  sanitizePersistedState,
} from './windowState.ts';

const APP_USER_MODEL_ID = 'com.audio.desktop';
const STATE_FILENAME = 'desktop-state.json';
const VAULT_FILENAME = 'credentials.vault.json';
const START_HIDDEN_FLAG = '--hidden';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let runningServer: RunningAudioServer | null = null;
let credentialVault: DesktopCredentialVault | null = null;
let updateController: DesktopUpdateController | null = null;
let persistedState: DesktopPersistedState = createDefaultPersistedState();
let currentMode: DesktopMode = 'compact';
let isQuitting = false;
let isShuttingDownServer = false;
let isApplyingModeBounds = false;
let stateSaveTimer: ReturnType<typeof setTimeout> | null = null;
let allowedOrigins: string[] = [];
let shortcutStatus: DesktopShortcutStatus = {
  accelerator: DEFAULT_GLOBAL_SHORTCUT,
  displayLabel: formatAcceleratorForWindows(DEFAULT_GLOBAL_SHORTCUT),
  registered: false,
  error: null,
};

function getStateFilePath(): string {
  return path.join(app.getPath('userData'), STATE_FILENAME);
}

function getVaultFilePath(): string {
  return path.join(app.getPath('userData'), VAULT_FILENAME);
}

function getAssetPath(filename: string): string {
  const packagedCandidate = path.join(process.resourcesPath, 'electron-assets', filename);
  if (app.isPackaged && fs.existsSync(packagedCandidate)) {
    return packagedCandidate;
  }
  return path.resolve(__dirname, '..', 'electron', 'assets', filename);
}

function loadPersistedState(): DesktopPersistedState {
  try {
    const filePath = getStateFilePath();
    if (!fs.existsSync(filePath)) {
      return createDefaultPersistedState();
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as unknown;
    return sanitizePersistedState(raw);
  } catch {
    return createDefaultPersistedState();
  }
}

function flushPersistedState(): void {
  if (stateSaveTimer) {
    clearTimeout(stateSaveTimer);
    stateSaveTimer = null;
  }
  let tmpPath: string | null = null;
  try {
    const filePath = getStateFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    tmpPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(persistedState, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, filePath);
  } catch {
    if (tmpPath) {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // Ignore temp file cleanup error.
      }
    }
    // Non-fatal persistence error; keep running cleanly.
  }
}

function schedulePersistedStateSave(): void {
  if (stateSaveTimer) {
    clearTimeout(stateSaveTimer);
  }
  stateSaveTimer = setTimeout(() => {
    flushPersistedState();
  }, 250);
}

function isStartupSupported(): boolean {
  return process.platform === 'win32' || process.platform === 'darwin';
}

function applyLoginItemSetting(enabled: boolean): boolean {
  if (!isStartupSupported()) {
    return false;
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: [START_HIDDEN_FLAG],
    });
    return true;
  } catch {
    return false;
  }
}

function getStatusSnapshot(): DesktopStatusSnapshot {
  const isVisible = mainWindow ? mainWindow.isVisible() && !mainWindow.isMinimized() : false;
  const isFocused = mainWindow ? mainWindow.isFocused() : false;
  const currentVersion = app.getVersion();
  const updateStatus =
    updateController?.getStatus() ??
    createInitialUpdateStatus({
      currentVersion,
      supported: false,
      unsupportedReason: 'Automatic updates are active in installed Windows builds.',
    });
  return {
    isDesktop: true,
    platform: process.platform,
    appVersion: currentVersion,
    mode: currentMode,
    isFocused,
    isVisible,
    settings: { ...persistedState.settings },
    shortcutStatus: { ...shortcutStatus },
    credentialStorageMode: credentialVault?.getStorageMode() ?? 'session-memory',
    notificationsSupported: Notification.isSupported(),
    startupSupported: isStartupSupported(),
    updateStatus,
  };
}

function sendToRenderer(channel: string, payload?: unknown): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (payload === undefined) {
    mainWindow.webContents.send(channel);
  } else {
    mainWindow.webContents.send(channel, payload);
  }
}

function broadcastVisibilityState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  sendToRenderer(IPC_CHANNELS.EVENT_VISIBILITY_CHANGED, {
    isVisible: mainWindow.isVisible() && !mainWindow.isMinimized(),
    isFocused: mainWindow.isFocused(),
  });
}

function captureCurrentBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed() || isApplyingModeBounds) {
    return;
  }
  if (mainWindow.isMinimized() || mainWindow.isMaximized()) {
    return;
  }
  const bounds = mainWindow.getBounds();
  persistedState.bounds[currentMode] = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  };
  schedulePersistedStateSave();
}

function getWorkAreas() {
  const primary = screen.getPrimaryDisplay().workArea;
  const displays = screen.getAllDisplays().map((display) => display.workArea);
  return { primary, displays };
}

function applyWindowMode(
  nextMode: DesktopMode,
  options: { notifyRenderer?: boolean; showWindow?: boolean } = {}
): void {
  const { notifyRenderer = false, showWindow = false } = options;

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (nextMode !== currentMode) {
      captureCurrentBounds();
    }

    const spec = MODE_WINDOW_SPECS[nextMode];
    const { primary, displays } = getWorkAreas();
    const targetBounds = resolveRestorableBounds(
      persistedState.bounds[nextMode],
      nextMode,
      displays,
      primary
    );

    isApplyingModeBounds = true;
    try {
      mainWindow.setResizable(spec.resizable);
      mainWindow.setMinimumSize(spec.minWidth, spec.minHeight);
      mainWindow.setBounds(targetBounds, false);
      mainWindow.setAlwaysOnTop(persistedState.settings.alwaysOnTop, 'floating');
      mainWindow.setSkipTaskbar(
        nextMode === 'expanded' ? false : !persistedState.settings.showInTaskbarWhenCompact
      );
    } finally {
      isApplyingModeBounds = false;
    }

    if (showWindow) {
      showAndFocusAssistant();
    }
  }

  currentMode = nextMode;
  persistedState.lastMode = nextMode;
  schedulePersistedStateSave();
  refreshTrayMenu();

  if (notifyRenderer) {
    sendToRenderer(IPC_CHANNELS.EVENT_MODE_CHANGED, nextMode);
  }
  broadcastVisibilityState();
}

function showAndFocusAssistant(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.setAlwaysOnTop(persistedState.settings.alwaysOnTop, 'floating');
  mainWindow.focus();
  sendToRenderer(IPC_CHANNELS.EVENT_FOCUS_INPUT);
  broadcastVisibilityState();
}

function hideAssistantToTray(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  captureCurrentBounds();
  mainWindow.hide();
  broadcastVisibilityState();
}

function toggleAssistantVisibility(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused() && !mainWindow.isMinimized()) {
    hideAssistantToTray();
    return;
  }
  showAndFocusAssistant();
}

function registerConfiguredShortcut(rawAccelerator: string): DesktopShortcutStatus {
  const validation = validateAndNormalizeShortcut(rawAccelerator);
  if (!validation.valid) {
    return {
      accelerator: persistedState.settings.globalShortcut,
      displayLabel: formatAcceleratorForWindows(persistedState.settings.globalShortcut),
      registered: globalShortcut.isRegistered(persistedState.settings.globalShortcut),
      error: validation.error ?? 'Invalid shortcut.',
    };
  }

  const previous = persistedState.settings.globalShortcut;
  const hadPrevious = globalShortcut.isRegistered(previous);
  if (previous !== validation.accelerator && hadPrevious) {
    globalShortcut.unregister(previous);
  } else if (globalShortcut.isRegistered(validation.accelerator)) {
    globalShortcut.unregister(validation.accelerator);
  }

  let registered = false;
  try {
    registered = globalShortcut.register(validation.accelerator, () => {
      toggleAssistantVisibility();
    });
  } catch {
    registered = false;
  }

  if (!registered) {
    // Restore previous shortcut if the new one is unavailable in Windows.
    if (previous !== validation.accelerator && hadPrevious) {
      try {
        globalShortcut.register(previous, () => {
          toggleAssistantVisibility();
        });
      } catch {
        // Ignore rollback registration failure.
      }
    }
    return {
      accelerator: validation.accelerator,
      displayLabel: validation.displayLabel,
      registered: false,
      error: `${validation.displayLabel} is currently in use by another application or unavailable.`,
    };
  }

  return {
    accelerator: validation.accelerator,
    displayLabel: validation.displayLabel,
    registered: true,
    error: null,
  };
}

function refreshTrayMenu(): void {
  if (!tray) {
    return;
  }

  const isExpanded = currentMode === 'expanded';
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open AUDIO',
      click: () => {
        showAndFocusAssistant();
      },
    },
    {
      label: isExpanded ? 'Switch to Compact Mode' : 'Switch to Expanded Mode',
      click: () => {
        applyWindowMode(isExpanded ? 'compact' : 'expanded', {
          notifyRenderer: true,
          showWindow: true,
        });
      },
    },
    {
      type: 'separator',
    },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: persistedState.settings.alwaysOnTop,
      click: (menuItem) => {
        applySettingsUpdate({ alwaysOnTop: menuItem.checked });
      },
    },
    {
      label: 'Check for Updates',
      enabled: Boolean(updateController?.getStatus().supported),
      click: () => {
        showAndFocusAssistant();
        void updateController?.checkForUpdates({ manual: true });
      },
    },
    {
      type: 'separator',
    },
    {
      label: 'Quit AUDIO',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.setToolTip(`AUDIO — ${shortcutStatus.displayLabel}`);
}

function createSystemTray(): void {
  if (tray) {
    return;
  }
  const trayIconPath = getAssetPath('tray.png');
  const icon = fs.existsSync(trayIconPath)
    ? nativeImage.createFromPath(trayIconPath)
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip(`AUDIO — ${shortcutStatus.displayLabel}`);
  tray.on('click', () => {
    toggleAssistantVisibility();
  });
  tray.on('double-click', () => {
    showAndFocusAssistant();
  });
  refreshTrayMenu();
}

function applySettingsUpdate(patch: Partial<DesktopSettings>): DesktopSettingsUpdateResult {
  const nextSettings: DesktopSettings = {
    ...persistedState.settings,
    ...patch,
  };

  if (patch.globalShortcut !== undefined) {
    const nextStatus = registerConfiguredShortcut(patch.globalShortcut);
    if (!nextStatus.registered) {
      shortcutStatus = {
        accelerator: persistedState.settings.globalShortcut,
        displayLabel: formatAcceleratorForWindows(persistedState.settings.globalShortcut),
        registered: globalShortcut.isRegistered(persistedState.settings.globalShortcut),
        error: nextStatus.error,
      };
      sendToRenderer(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, getStatusSnapshot());
      return {
        ok: false,
        settings: { ...persistedState.settings },
        shortcutStatus: { ...shortcutStatus },
        error: nextStatus.error ?? 'Could not register that shortcut.',
      };
    }
    shortcutStatus = nextStatus;
    nextSettings.globalShortcut = nextStatus.accelerator;
  }

  if (patch.alwaysOnTop !== undefined && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(patch.alwaysOnTop, 'floating');
  }

  if (patch.showInTaskbarWhenCompact !== undefined && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setSkipTaskbar(
      currentMode === 'expanded' ? false : !patch.showInTaskbarWhenCompact
    );
  }

  if (patch.launchOnStartup !== undefined && isStartupSupported()) {
    applyLoginItemSetting(patch.launchOnStartup);
  }

  persistedState.settings = nextSettings;
  schedulePersistedStateSave();
  refreshTrayMenu();

  const snapshot = getStatusSnapshot();
  sendToRenderer(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, snapshot);

  return {
    ok: true,
    settings: snapshot.settings,
    shortcutStatus: snapshot.shortcutStatus,
  };
}

function assertTrustedIpcSender(event: IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url ?? event.sender.getURL();
  if (!isTrustedSenderUrl(senderUrl, allowedOrigins)) {
    throw new Error('Blocked IPC call from untrusted origin.');
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.GET_STATE, (event) => {
    assertTrustedIpcSender(event);
    return getStatusSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.SET_MODE, (event, rawMode: unknown) => {
    assertTrustedIpcSender(event);
    const validated = validateModePayload(rawMode);
    if (!validated.ok) {
      return { ok: false, mode: currentMode, error: validated.error };
    }
    applyWindowMode(validated.value, { notifyRenderer: false });
    return { ok: true, mode: currentMode };
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_SETTINGS, (event, rawPatch: unknown) => {
    assertTrustedIpcSender(event);
    const validated = validateSettingsPatchPayload(rawPatch);
    if (!validated.ok) {
      return {
        ok: false,
        settings: { ...persistedState.settings },
        shortcutStatus: { ...shortcutStatus },
        error: validated.error,
      } satisfies DesktopSettingsUpdateResult;
    }
    return applySettingsUpdate(validated.value);
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_HIDE, (event) => {
    assertTrustedIpcSender(event);
    hideAssistantToTray();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE_TO_TRAY, (event) => {
    assertTrustedIpcSender(event);
    hideAssistantToTray();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, (event) => {
    assertTrustedIpcSender(event);
    if (persistedState.settings.minimizeToTrayOnClose) {
      hideAssistantToTray();
    } else {
      isQuitting = true;
      app.quit();
    }
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.SHOW_NOTIFICATION, (event, rawPayload: unknown) => {
    assertTrustedIpcSender(event);
    if (!persistedState.settings.notificationsEnabled || !Notification.isSupported()) {
      return { ok: false, error: 'Notifications are disabled or unsupported.' };
    }
    const validated = validateNotificationPayload(rawPayload);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    const iconPath = getAssetPath('icon.png');
    const notification = new Notification({
      title: validated.value.title,
      body: validated.value.body,
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      silent: false,
    });
    notification.on('click', () => {
      showAndFocusAssistant();
    });
    notification.show();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.QUIT_APP, (event) => {
    assertTrustedIpcSender(event);
    isQuitting = true;
    app.quit();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.GET_UPDATE_STATE, (event) => {
    assertTrustedIpcSender(event);
    return (
      updateController?.getStatus() ??
      createInitialUpdateStatus({
        currentVersion: app.getVersion(),
        supported: false,
      })
    );
  });

  ipcMain.handle(IPC_CHANNELS.CHECK_FOR_UPDATES, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: app.getVersion(),
        supported: false,
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? undefined };
    }
    return updateController.checkForUpdates({ manual: true });
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_UPDATE, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: app.getVersion(),
        supported: false,
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? undefined };
    }
    return updateController.downloadUpdate();
  });

  ipcMain.handle(IPC_CHANNELS.INSTALL_UPDATE, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: app.getVersion(),
        supported: false,
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? undefined };
    }
    return updateController.quitAndInstall();
  });

  ipcMain.handle(IPC_CHANNELS.DISMISS_UPDATE, (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: app.getVersion(),
        supported: false,
      });
      return { ok: true, status: fallback };
    }
    return updateController.dismissUpdate();
  });
}

function setupAutoUpdater(): void {
  updateController = createDesktopUpdateController({
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    loadAutoUpdater: () => {
      // Loaded lazily in packaged Windows builds so dev mode stays lightweight.
      const mod = require('electron-updater') as { autoUpdater: AutoUpdaterLike };
      return mod.autoUpdater;
    },
    onStatusChange: (snapshot) => {
      sendToRenderer(IPC_CHANNELS.EVENT_UPDATE_CHANGED, snapshot);
    },
    onNotifyUser: (title, body) => {
      if (!persistedState.settings.notificationsEnabled || !Notification.isSupported()) {
        return;
      }
      const iconPath = getAssetPath('icon.png');
      const notification = new Notification({
        title,
        body,
        icon: fs.existsSync(iconPath) ? iconPath : undefined,
        silent: false,
      });
      notification.on('click', () => {
        showAndFocusAssistant();
      });
      notification.show();
    },
    onBeforeInstall: async () => {
      isQuitting = true;
      updateController?.dispose();
      captureCurrentBounds();
      flushPersistedState();
      globalShortcut.unregisterAll();
      if (tray) {
        tray.destroy();
        tray = null;
      }
      if (runningServer) {
        const serverToClose = runningServer;
        runningServer = null;
        isShuttingDownServer = true;
        await serverToClose.close();
      }
    },
  });
}

function setupCredentialVault(): void {
  credentialVault = createDesktopCredentialVault({
    vaultFilePath: getVaultFilePath(),
    encryption: {
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      encrypt: (plaintext: string) => safeStorage.encryptString(plaintext),
      decrypt: (ciphertext: Buffer) => safeStorage.decryptString(ciphertext),
    },
  });

  registerCredentialPersistence({
    saveKey: (providerId, apiKey) => {
      credentialVault?.setKey(providerId, apiKey);
    },
    deleteKey: (providerId) => {
      credentialVault?.deleteKey(providerId);
    },
  });

  // Hydrate previously encrypted desktop keys strictly inside the server process.
  const storedKeys = credentialVault.loadAll();
  for (const [providerId, apiKey] of Object.entries(storedKeys)) {
    if (apiKey) {
      setRuntimeProviderKey(providerId as Parameters<typeof setRuntimeProviderKey>[0], apiKey, {
        skipPersistence: true,
      });
    }
  }
}

function configureSessionSecurity(): void {
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const candidate = requestingOrigin || webContents?.getURL();
    const isTrusted = isTrustedSenderUrl(candidate, allowedOrigins);
    return isTrusted && permission === 'media';
  });

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const requestingUrl = webContents.getURL();
    const isTrusted = isTrustedSenderUrl(requestingUrl, allowedOrigins);
    // Allow microphone access solely for AUDIO's own local origin to support voice input.
    if (isTrusted && permission === 'media') {
      callback(true);
      return;
    }
    callback(false);
  });
}

async function waitForBackendHealth(baseUrl: string, timeoutMs = 8000): Promise<void> {
  const healthUrl = `${baseUrl}/api/health`;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(healthUrl);
      if (response.ok) {
        const data = (await response.json()) as { ok?: unknown };
        if (data.ok === true) {
          return;
        }
      }
    } catch {
      // Retry until deadline while the embedded loopback server finishes initializing.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('AUDIO local backend did not respond to readiness check in time.');
}

function createMainWindow(rendererUrl: string, startHidden: boolean): BrowserWindow {
  const initialMode: DesktopMode = persistedState.lastMode;
  currentMode = initialMode;
  const spec = MODE_WINDOW_SPECS[initialMode];
  const { primary, displays } = getWorkAreas();
  const bounds = resolveRestorableBounds(
    persistedState.bounds[initialMode],
    initialMode,
    displays,
    primary
  );

  const iconPath = getAssetPath('icon.png');
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: spec.minWidth,
    minHeight: spec.minHeight,
    resizable: spec.resizable,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: persistedState.settings.alwaysOnTop,
    skipTaskbar:
      initialMode === 'expanded' ? false : !persistedState.settings.showInTaskbarWhenCompact,
    show: false,
    title: 'AUDIO',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true,
    },
  });

  win.setAlwaysOnTop(persistedState.settings.alwaysOnTop, 'floating');
  win.setMenuBarVisibility(false);

  // Block untrusted popups, redirects, and top-level navigations.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedSenderUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });
  win.webContents.on('will-redirect', (event, targetUrl) => {
    if (!isTrustedSenderUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });

  // Handle renderer crashes, load failures, and unresponsive hangs cleanly.
  win.webContents.on('render-process-gone', (_event, details) => {
    if (isQuitting || details.reason === 'clean-exit') {
      return;
    }
    void dialog
      .showMessageBox(win, {
        type: 'error',
        title: 'AUDIO stopped unexpectedly',
        message: 'The AUDIO interface encountered an unexpected error.',
        detail: `Reason: ${details.reason}`,
        buttons: ['Reload AUDIO', 'Quit'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0 && !win.isDestroyed()) {
          void win.loadURL(rendererUrl);
        } else {
          isQuitting = true;
          app.quit();
        }
      });
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || isQuitting || errorCode === -3) {
      return;
    }
    console.error(`AUDIO failed to load ${validatedURL}: ${errorDescription} (${errorCode})`);
  });

  win.on('unresponsive', () => {
    if (isQuitting) {
      return;
    }
    void dialog
      .showMessageBox(win, {
        type: 'warning',
        title: 'AUDIO is not responding',
        message: 'The AUDIO window stopped responding. Wait or reload the interface?',
        buttons: ['Wait', 'Reload AUDIO'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        if (response === 1 && !win.isDestroyed()) {
          win.webContents.reloadIgnoringCache();
        }
      });
  });

  win.on('move', () => captureCurrentBounds());
  win.on('resize', () => captureCurrentBounds());
  win.on('focus', () => broadcastVisibilityState());
  win.on('blur', () => broadcastVisibilityState());
  win.on('show', () => broadcastVisibilityState());
  win.on('hide', () => broadcastVisibilityState());

  win.on('close', (event) => {
    captureCurrentBounds();
    if (!isQuitting && persistedState.settings.minimizeToTrayOnClose) {
      event.preventDefault();
      hideAssistantToTray();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.once('ready-to-show', () => {
    if (!startHidden) {
      win.show();
      win.focus();
    }
    broadcastVisibilityState();
  });

  void win.loadURL(rendererUrl);
  return win;
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId(APP_USER_MODEL_ID);
  persistedState = loadPersistedState();

  const isDev = !app.isPackaged && process.env.NODE_ENV === 'development';
  const startHidden = process.argv.includes(START_HIDDEN_FLAG);

  setupCredentialVault();

  const distDir = path.resolve(__dirname, '..', 'dist');
  const devUrl = process.env.ELECTRON_RENDERER_URL?.trim();

  if (isDev && devUrl) {
    const parsedDevUrl = new URL(devUrl);
    if (
      parsedDevUrl.protocol !== 'http:' ||
      (parsedDevUrl.hostname !== 'localhost' && parsedDevUrl.hostname !== '127.0.0.1')
    ) {
      throw new Error('ELECTRON_RENDERER_URL must point to a local loopback server.');
    }
    allowedOrigins = [parsedDevUrl.origin];
    // Start embedded API server even in dev if not already supplied by external runner.
    const startEmbeddedApi = process.env.AUDIO_START_EMBEDDED_SERVER === '1';
    if (startEmbeddedApi) {
      runningServer = await startAudioServer({
        host: '127.0.0.1',
        port: 0,
        isProduction: false,
        restrictToLoopback: true,
      });
      await waitForBackendHealth(`http://127.0.0.1:${runningServer.port}`);
    }
  } else {
    runningServer = await startAudioServer({
      host: '127.0.0.1',
      port: 0,
      isProduction: true,
      staticDir: distDir,
      restrictToLoopback: true,
      requireStaticDir: true,
    });
    const localUrl = `http://127.0.0.1:${runningServer.port}`;
    await waitForBackendHealth(localUrl);
    allowedOrigins = [localUrl];
  }

  const rendererUrl = isDev && devUrl ? devUrl : `http://127.0.0.1:${runningServer?.port}`;

  configureSessionSecurity();
  setupAutoUpdater();
  registerIpcHandlers();

  shortcutStatus = registerConfiguredShortcut(persistedState.settings.globalShortcut);
  createSystemTray();
  mainWindow = createMainWindow(rendererUrl, startHidden);
  updateController?.startScheduling();

  app.on('activate', () => {
    showAndFocusAssistant();
  });
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusAssistant();
  });

  app.on('window-all-closed', () => {
    if (!persistedState.settings.minimizeToTrayOnClose || isQuitting) {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    updateController?.dispose();
    captureCurrentBounds();
    flushPersistedState();
  });

  app.on('will-quit', (event) => {
    updateController?.dispose();
    globalShortcut.unregisterAll();
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (runningServer && !isShuttingDownServer) {
      event.preventDefault();
      isShuttingDownServer = true;
      const serverToClose = runningServer;
      runningServer = null;
      void serverToClose.close().finally(() => {
        app.quit();
      });
    }
  });

  void app.whenReady().then(bootstrap).catch((error) => {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Failed to launch AUDIO desktop shell:', message);
    dialog.showErrorBox(
      'AUDIO could not start',
      `The desktop application failed to initialize its local backend.\n\n${message}`
    );
    app.quit();
  });
}
