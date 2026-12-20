import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type DesktopMode,
  type DesktopNotificationPayload,
  type DesktopSettings,
  type DesktopSettingsUpdateResult,
  type DesktopStatusSnapshot,
  type UpdateActionResult,
  type UpdateStatusSnapshot,
} from './desktopTypes.ts';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => {
    listener(payload);
  };
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const audioDesktopBridge = {
  isDesktop: true as const,

  getState: (): Promise<DesktopStatusSnapshot> => ipcRenderer.invoke(IPC_CHANNELS.GET_STATE),

  setMode: (mode: DesktopMode): Promise<{ ok: boolean; mode: DesktopMode; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_MODE, mode),

  updateSettings: (patch: Partial<DesktopSettings>): Promise<DesktopSettingsUpdateResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, patch),

  hideWindow: (): Promise<{ ok: boolean }> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE),

  closeWindow: (): Promise<{ ok: boolean }> => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),

  minimizeToTray: (): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE_TO_TRAY),

  showNotification: (payload: DesktopNotificationPayload): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SHOW_NOTIFICATION, payload),

  quitApp: (): Promise<{ ok: boolean }> => ipcRenderer.invoke(IPC_CHANNELS.QUIT_APP),

  getUpdateState: (): Promise<UpdateStatusSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_UPDATE_STATE),

  checkForUpdates: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.CHECK_FOR_UPDATES),

  downloadUpdate: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_UPDATE),

  installUpdate: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.INSTALL_UPDATE),

  dismissUpdate: (): Promise<UpdateActionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.DISMISS_UPDATE),

  onModeChanged: (listener: (mode: DesktopMode) => void): (() => void) =>
    subscribe<DesktopMode>(IPC_CHANNELS.EVENT_MODE_CHANGED, listener),

  onFocusInput: (listener: () => void): (() => void) => {
    const handler = () => listener();
    ipcRenderer.on(IPC_CHANNELS.EVENT_FOCUS_INPUT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.EVENT_FOCUS_INPUT, handler);
    };
  },

  onSettingsChanged: (listener: (snapshot: DesktopStatusSnapshot) => void): (() => void) =>
    subscribe<DesktopStatusSnapshot>(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener),

  onVisibilityChanged: (
    listener: (state: { isVisible: boolean; isFocused: boolean }) => void
  ): (() => void) =>
    subscribe<{ isVisible: boolean; isFocused: boolean }>(
      IPC_CHANNELS.EVENT_VISIBILITY_CHANGED,
      listener
    ),

  onUpdateChanged: (listener: (snapshot: UpdateStatusSnapshot) => void): (() => void) =>
    subscribe<UpdateStatusSnapshot>(IPC_CHANNELS.EVENT_UPDATE_CHANGED, listener),
};

contextBridge.exposeInMainWorld('audioDesktop', audioDesktopBridge);
