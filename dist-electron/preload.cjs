// electron/preload.ts
var import_electron = require("electron");

// electron/desktopTypes.ts
var IPC_CHANNELS = {
  GET_STATE: "audio:desktop:get-state",
  SET_MODE: "audio:desktop:set-mode",
  UPDATE_SETTINGS: "audio:desktop:update-settings",
  WINDOW_HIDE: "audio:desktop:window-hide",
  WINDOW_CLOSE: "audio:desktop:window-close",
  WINDOW_MINIMIZE_TO_TRAY: "audio:desktop:window-minimize-to-tray",
  SHOW_NOTIFICATION: "audio:desktop:show-notification",
  QUIT_APP: "audio:desktop:quit-app",
  GET_UPDATE_STATE: "audio:desktop:get-update-state",
  CHECK_FOR_UPDATES: "audio:desktop:check-for-updates",
  DOWNLOAD_UPDATE: "audio:desktop:download-update",
  INSTALL_UPDATE: "audio:desktop:install-update",
  DISMISS_UPDATE: "audio:desktop:dismiss-update",
  EVENT_MODE_CHANGED: "audio:desktop:event-mode-changed",
  EVENT_FOCUS_INPUT: "audio:desktop:event-focus-input",
  EVENT_SETTINGS_CHANGED: "audio:desktop:event-settings-changed",
  EVENT_VISIBILITY_CHANGED: "audio:desktop:event-visibility-changed",
  EVENT_UPDATE_CHANGED: "audio:desktop:event-update-changed"
};

// electron/preload.ts
function subscribe(channel, listener) {
  const handler = (_event, payload) => {
    listener(payload);
  };
  import_electron.ipcRenderer.on(channel, handler);
  return () => {
    import_electron.ipcRenderer.removeListener(channel, handler);
  };
}
var audioDesktopBridge = {
  isDesktop: true,
  getState: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.GET_STATE),
  setMode: (mode) => import_electron.ipcRenderer.invoke(IPC_CHANNELS.SET_MODE, mode),
  updateSettings: (patch) => import_electron.ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, patch),
  hideWindow: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE),
  closeWindow: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
  minimizeToTray: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE_TO_TRAY),
  showNotification: (payload) => import_electron.ipcRenderer.invoke(IPC_CHANNELS.SHOW_NOTIFICATION, payload),
  quitApp: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.QUIT_APP),
  getUpdateState: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.GET_UPDATE_STATE),
  checkForUpdates: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.CHECK_FOR_UPDATES),
  downloadUpdate: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_UPDATE),
  installUpdate: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.INSTALL_UPDATE),
  dismissUpdate: () => import_electron.ipcRenderer.invoke(IPC_CHANNELS.DISMISS_UPDATE),
  onModeChanged: (listener) => subscribe(IPC_CHANNELS.EVENT_MODE_CHANGED, listener),
  onFocusInput: (listener) => {
    const handler = () => listener();
    import_electron.ipcRenderer.on(IPC_CHANNELS.EVENT_FOCUS_INPUT, handler);
    return () => {
      import_electron.ipcRenderer.removeListener(IPC_CHANNELS.EVENT_FOCUS_INPUT, handler);
    };
  },
  onSettingsChanged: (listener) => subscribe(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener),
  onVisibilityChanged: (listener) => subscribe(
    IPC_CHANNELS.EVENT_VISIBILITY_CHANGED,
    listener
  ),
  onUpdateChanged: (listener) => subscribe(IPC_CHANNELS.EVENT_UPDATE_CHANGED, listener)
};
import_electron.contextBridge.exposeInMainWorld("audioDesktop", audioDesktopBridge);
//# sourceMappingURL=preload.cjs.map
