import type { AssistantViewMode } from '../../types/audio';
import type {
  AudioDesktopBridge,
  DesktopNotificationPayload,
  DesktopSettings,
  DesktopSettingsUpdateResult,
  DesktopStatusSnapshot,
  UpdateActionResult,
  UpdateStatusSnapshot,
} from '../../types/desktop';

function getBridge(): AudioDesktopBridge | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate = window.audioDesktop;
  if (!candidate || candidate.isDesktop !== true) {
    return null;
  }
  return candidate;
}

export function isDesktopApp(): boolean {
  return getBridge() !== null;
}

export async function getDesktopState(): Promise<DesktopStatusSnapshot | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.getState();
}

export async function setDesktopWindowMode(mode: AssistantViewMode): Promise<void> {
  const bridge = getBridge();
  if (!bridge) {
    return;
  }
  await bridge.setMode(mode);
}

export async function updateDesktopSettings(
  patch: Partial<DesktopSettings>
): Promise<DesktopSettingsUpdateResult | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.updateSettings(patch);
}

export async function closeDesktopWindow(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) {
    return;
  }
  await bridge.closeWindow();
}

export async function hideDesktopWindow(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) {
    return;
  }
  await bridge.hideWindow();
}

export async function sendDesktopNotification(
  payload: DesktopNotificationPayload
): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) {
    return false;
  }
  const result = await bridge.showNotification(payload);
  return result.ok;
}

export async function quitDesktopApp(): Promise<void> {
  const bridge = getBridge();
  if (!bridge) {
    return;
  }
  await bridge.quitApp();
}

export async function getDesktopUpdateState(): Promise<UpdateStatusSnapshot | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.getUpdateState();
}

export async function checkForDesktopUpdates(): Promise<UpdateActionResult | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.checkForUpdates();
}

export async function downloadDesktopUpdate(): Promise<UpdateActionResult | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.downloadUpdate();
}

export async function installDesktopUpdate(): Promise<UpdateActionResult | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.installUpdate();
}

export async function dismissDesktopUpdate(): Promise<UpdateActionResult | null> {
  const bridge = getBridge();
  if (!bridge) {
    return null;
  }
  return bridge.dismissUpdate();
}

export function subscribeDesktopModeChanged(
  listener: (mode: AssistantViewMode) => void
): () => void {
  const bridge = getBridge();
  return bridge ? bridge.onModeChanged(listener) : () => {};
}

export function subscribeDesktopFocusInput(listener: () => void): () => void {
  const bridge = getBridge();
  return bridge ? bridge.onFocusInput(listener) : () => {};
}

export function subscribeDesktopSettingsChanged(
  listener: (snapshot: DesktopStatusSnapshot) => void
): () => void {
  const bridge = getBridge();
  return bridge ? bridge.onSettingsChanged(listener) : () => {};
}

export function subscribeDesktopVisibilityChanged(
  listener: (state: { isVisible: boolean; isFocused: boolean }) => void
): () => void {
  const bridge = getBridge();
  return bridge ? bridge.onVisibilityChanged(listener) : () => {};
}

export function subscribeDesktopUpdateChanged(
  listener: (snapshot: UpdateStatusSnapshot) => void
): () => void {
  const bridge = getBridge();
  return bridge ? bridge.onUpdateChanged(listener) : () => {};
}
