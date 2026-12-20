import type { AssistantViewMode } from './audio';

export type DesktopCredentialStorageMode = 'os-encrypted' | 'session-memory';

export interface DesktopSettings {
  alwaysOnTop: boolean;
  globalShortcut: string;
  minimizeToTrayOnClose: boolean;
  launchOnStartup: boolean;
  notificationsEnabled: boolean;
  showInTaskbarWhenCompact: boolean;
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
  mode: AssistantViewMode;
  isFocused: boolean;
  isVisible: boolean;
  settings: DesktopSettings;
  shortcutStatus: DesktopShortcutStatus;
  credentialStorageMode: DesktopCredentialStorageMode;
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

export interface AudioDesktopBridge {
  readonly isDesktop: true;
  getState: () => Promise<DesktopStatusSnapshot>;
  setMode: (mode: AssistantViewMode) => Promise<{ ok: boolean; mode: AssistantViewMode; error?: string }>;
  updateSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettingsUpdateResult>;
  hideWindow: () => Promise<{ ok: boolean }>;
  closeWindow: () => Promise<{ ok: boolean }>;
  minimizeToTray: () => Promise<{ ok: boolean }>;
  showNotification: (payload: DesktopNotificationPayload) => Promise<{ ok: boolean; error?: string }>;
  quitApp: () => Promise<{ ok: boolean }>;
  getUpdateState: () => Promise<UpdateStatusSnapshot>;
  checkForUpdates: () => Promise<UpdateActionResult>;
  downloadUpdate: () => Promise<UpdateActionResult>;
  installUpdate: () => Promise<UpdateActionResult>;
  dismissUpdate: () => Promise<UpdateActionResult>;
  onModeChanged: (listener: (mode: AssistantViewMode) => void) => () => void;
  onFocusInput: (listener: () => void) => () => void;
  onSettingsChanged: (listener: (snapshot: DesktopStatusSnapshot) => void) => () => void;
  onVisibilityChanged: (
    listener: (state: { isVisible: boolean; isFocused: boolean }) => void
  ) => () => void;
  onUpdateChanged: (listener: (snapshot: UpdateStatusSnapshot) => void) => () => void;
}

declare global {
  interface Window {
    audioDesktop?: AudioDesktopBridge;
  }
}
