export type DesktopMode = 'compact' | 'expanded' | 'minimized';

export type CredentialStorageMode = 'os-encrypted' | 'session-memory';

export interface DesktopWindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopWindowBoundsMap {
  compact: DesktopWindowBounds | null;
  expanded: DesktopWindowBounds | null;
  minimized: DesktopWindowBounds | null;
}

export interface DesktopSettings {
  alwaysOnTop: boolean;
  globalShortcut: string;
  minimizeToTrayOnClose: boolean;
  launchOnStartup: boolean;
  notificationsEnabled: boolean;
  showInTaskbarWhenCompact: boolean;
}

export interface DesktopPersistedState {
  version: 1;
  settings: DesktopSettings;
  lastMode: DesktopMode;
  bounds: DesktopWindowBoundsMap;
}

export interface DesktopShortcutStatus {
  accelerator: string;
  displayLabel: string;
  registered: boolean;
  error: string | null;
}

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatusSnapshot {
  state: UpdateState;
  currentVersion: string;
  availableVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  downloadPercent: number;
  bytesPerSecond: number;
  transferredBytes: number;
  totalBytes: number;
  lastCheckedAt: string | null;
  dismissedVersion: string | null;
  errorMessage: string | null;
  supported: boolean;
  unsupportedReason: string | null;
  canCheck: boolean;
  canDownload: boolean;
  canInstall: boolean;
}

export interface UpdateActionResult {
  ok: boolean;
  status: UpdateStatusSnapshot;
  error?: string;
}

export interface DesktopStatusSnapshot {
  isDesktop: true;
  platform: string;
  appVersion: string;
  mode: DesktopMode;
  isFocused: boolean;
  isVisible: boolean;
  settings: DesktopSettings;
  shortcutStatus: DesktopShortcutStatus;
  credentialStorageMode: CredentialStorageMode;
  notificationsSupported: boolean;
  startupSupported: boolean;
  updateStatus: UpdateStatusSnapshot;
}

export interface DesktopNotificationPayload {
  title: string;
  body: string;
}

export interface DesktopSettingsUpdateResult {
  ok: boolean;
  settings: DesktopSettings;
  shortcutStatus: DesktopShortcutStatus;
  error?: string;
}

export const DEFAULT_GLOBAL_SHORTCUT = 'CommandOrControl+Shift+Space';

export const DEFAULT_DESKTOP_SETTINGS: DesktopSettings = {
  alwaysOnTop: true,
  globalShortcut: DEFAULT_GLOBAL_SHORTCUT,
  minimizeToTrayOnClose: true,
  launchOnStartup: false,
  notificationsEnabled: true,
  showInTaskbarWhenCompact: true,
};

export const IPC_CHANNELS = {
  GET_STATE: 'audio:desktop:get-state',
  SET_MODE: 'audio:desktop:set-mode',
  UPDATE_SETTINGS: 'audio:desktop:update-settings',
  WINDOW_HIDE: 'audio:desktop:window-hide',
  WINDOW_CLOSE: 'audio:desktop:window-close',
  WINDOW_MINIMIZE_TO_TRAY: 'audio:desktop:window-minimize-to-tray',
  SHOW_NOTIFICATION: 'audio:desktop:show-notification',
  QUIT_APP: 'audio:desktop:quit-app',
  GET_UPDATE_STATE: 'audio:desktop:get-update-state',
  CHECK_FOR_UPDATES: 'audio:desktop:check-for-updates',
  DOWNLOAD_UPDATE: 'audio:desktop:download-update',
  INSTALL_UPDATE: 'audio:desktop:install-update',
  DISMISS_UPDATE: 'audio:desktop:dismiss-update',
  EVENT_MODE_CHANGED: 'audio:desktop:event-mode-changed',
  EVENT_FOCUS_INPUT: 'audio:desktop:event-focus-input',
  EVENT_SETTINGS_CHANGED: 'audio:desktop:event-settings-changed',
  EVENT_VISIBILITY_CHANGED: 'audio:desktop:event-visibility-changed',
  EVENT_UPDATE_CHANGED: 'audio:desktop:event-update-changed',
} as const;
