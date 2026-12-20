import {
  DEFAULT_DESKTOP_SETTINGS,
  type DesktopMode,
  type DesktopPersistedState,
  type DesktopSettings,
  type DesktopWindowBounds,
  type DesktopWindowBoundsMap,
} from './desktopTypes.ts';
import { sanitizePersistedShortcut } from './shortcutUtils.ts';

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ModeWindowSpec {
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
}

export const MODE_WINDOW_SPECS: Record<DesktopMode, ModeWindowSpec> = {
  compact: {
    defaultWidth: 632,
    defaultHeight: 236,
    minWidth: 440,
    minHeight: 170,
    resizable: false,
  },
  expanded: {
    defaultWidth: 1160,
    defaultHeight: 760,
    minWidth: 760,
    minHeight: 540,
    resizable: true,
  },
  minimized: {
    defaultWidth: 324,
    defaultHeight: 68,
    minWidth: 300,
    minHeight: 64,
    resizable: false,
  },
};

export const MIN_VISIBLE_PX = 80;

export function isDesktopMode(value: unknown): value is DesktopMode {
  return value === 'compact' || value === 'expanded' || value === 'minimized';
}

export function isValidBounds(value: unknown): value is DesktopWindowBounds {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const b = value as Record<string, unknown>;
  return (
    typeof b.x === 'number' &&
    Number.isFinite(b.x) &&
    typeof b.y === 'number' &&
    Number.isFinite(b.y) &&
    typeof b.width === 'number' &&
    Number.isFinite(b.width) &&
    b.width > 0 &&
    typeof b.height === 'number' &&
    Number.isFinite(b.height) &&
    b.height > 0
  );
}

export function computeDefaultBoundsForMode(
  mode: DesktopMode,
  primaryWorkArea: DisplayWorkArea
): DesktopWindowBounds {
  const spec = MODE_WINDOW_SPECS[mode];
  const width = Math.min(spec.defaultWidth, Math.max(spec.minWidth, primaryWorkArea.width - 32));
  const height = Math.min(spec.defaultHeight, Math.max(spec.minHeight, primaryWorkArea.height - 32));
  const clampedWidth = Math.min(width, primaryWorkArea.width);
  const clampedHeight = Math.min(height, primaryWorkArea.height);

  if (mode === 'minimized') {
    return {
      x: Math.round(primaryWorkArea.x + (primaryWorkArea.width - clampedWidth) / 2),
      y: Math.round(primaryWorkArea.y + primaryWorkArea.height - clampedHeight - 28),
      width: Math.round(clampedWidth),
      height: Math.round(clampedHeight),
    };
  }

  const verticalBias = mode === 'compact' ? 0.36 : 0.5;
  return {
    x: Math.round(primaryWorkArea.x + (primaryWorkArea.width - clampedWidth) / 2),
    y: Math.round(primaryWorkArea.y + (primaryWorkArea.height - clampedHeight) * verticalBias),
    width: Math.round(clampedWidth),
    height: Math.round(clampedHeight),
  };
}

function intersectionArea(a: DesktopWindowBounds, b: DisplayWorkArea): number {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) {
    return 0;
  }
  return (right - left) * (bottom - top);
}

export function clampBoundsToWorkArea(
  bounds: DesktopWindowBounds,
  mode: DesktopMode,
  workArea: DisplayWorkArea
): DesktopWindowBounds {
  const spec = MODE_WINDOW_SPECS[mode];
  const width = Math.round(
    Math.min(Math.max(bounds.width, spec.minWidth), Math.max(spec.minWidth, workArea.width))
  );
  const height = Math.round(
    Math.min(Math.max(bounds.height, spec.minHeight), Math.max(spec.minHeight, workArea.height))
  );
  const effectiveWidth = Math.min(width, workArea.width);
  const effectiveHeight = Math.min(height, workArea.height);
  const maxX = workArea.x + Math.max(0, workArea.width - effectiveWidth);
  const maxY = workArea.y + Math.max(0, workArea.height - effectiveHeight);

  return {
    x: Math.round(Math.min(Math.max(bounds.x, workArea.x), maxX)),
    y: Math.round(Math.min(Math.max(bounds.y, workArea.y), maxY)),
    width: effectiveWidth,
    height: effectiveHeight,
  };
}

export function resolveRestorableBounds(
  saved: DesktopWindowBounds | null | undefined,
  mode: DesktopMode,
  displays: readonly DisplayWorkArea[],
  primaryWorkArea: DisplayWorkArea
): DesktopWindowBounds {
  if (!saved || !isValidBounds(saved)) {
    return computeDefaultBoundsForMode(mode, primaryWorkArea);
  }

  const spec = MODE_WINDOW_SPECS[mode];
  const normalizedSaved: DesktopWindowBounds = spec.resizable
    ? saved
    : {
        x: saved.x,
        y: saved.y,
        width: spec.defaultWidth,
        height: spec.defaultHeight,
      };

  const candidates = displays.length > 0 ? displays : [primaryWorkArea];
  let bestDisplay: DisplayWorkArea | null = null;
  let bestOverlap = 0;

  for (const display of candidates) {
    const overlap = intersectionArea(normalizedSaved, display);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestDisplay = display;
    }
  }

  const minRequiredArea = Math.min(
    normalizedSaved.width * normalizedSaved.height * 0.2,
    MIN_VISIBLE_PX * MIN_VISIBLE_PX
  );

  if (!bestDisplay || bestOverlap < minRequiredArea) {
    return computeDefaultBoundsForMode(mode, primaryWorkArea);
  }

  return clampBoundsToWorkArea(normalizedSaved, mode, bestDisplay);
}

export function createDefaultPersistedState(): DesktopPersistedState {
  return {
    version: 1,
    settings: { ...DEFAULT_DESKTOP_SETTINGS },
    lastMode: 'compact',
    bounds: {
      compact: null,
      expanded: null,
      minimized: null,
    },
  };
}

export function sanitizePersistedState(raw: unknown): DesktopPersistedState {
  const defaults = createDefaultPersistedState();
  if (typeof raw !== 'object' || raw === null) {
    return defaults;
  }

  const record = raw as Record<string, unknown>;
  const rawSettings =
    typeof record.settings === 'object' && record.settings !== null
      ? (record.settings as Record<string, unknown>)
      : {};

  const settings: DesktopSettings = {
    alwaysOnTop:
      typeof rawSettings.alwaysOnTop === 'boolean'
        ? rawSettings.alwaysOnTop
        : DEFAULT_DESKTOP_SETTINGS.alwaysOnTop,
    globalShortcut: sanitizePersistedShortcut(rawSettings.globalShortcut),
    minimizeToTrayOnClose:
      typeof rawSettings.minimizeToTrayOnClose === 'boolean'
        ? rawSettings.minimizeToTrayOnClose
        : DEFAULT_DESKTOP_SETTINGS.minimizeToTrayOnClose,
    launchOnStartup:
      typeof rawSettings.launchOnStartup === 'boolean'
        ? rawSettings.launchOnStartup
        : DEFAULT_DESKTOP_SETTINGS.launchOnStartup,
    notificationsEnabled:
      typeof rawSettings.notificationsEnabled === 'boolean'
        ? rawSettings.notificationsEnabled
        : DEFAULT_DESKTOP_SETTINGS.notificationsEnabled,
    showInTaskbarWhenCompact:
      typeof rawSettings.showInTaskbarWhenCompact === 'boolean'
        ? rawSettings.showInTaskbarWhenCompact
        : DEFAULT_DESKTOP_SETTINGS.showInTaskbarWhenCompact,
  };

  const rawBounds =
    typeof record.bounds === 'object' && record.bounds !== null
      ? (record.bounds as Record<string, unknown>)
      : {};

  const bounds: DesktopWindowBoundsMap = {
    compact: isValidBounds(rawBounds.compact) ? rawBounds.compact : null,
    expanded: isValidBounds(rawBounds.expanded) ? rawBounds.expanded : null,
    minimized: isValidBounds(rawBounds.minimized) ? rawBounds.minimized : null,
  };

  const lastMode: DesktopMode = isDesktopMode(record.lastMode) ? record.lastMode : 'compact';

  return {
    version: 1,
    settings,
    lastMode,
    bounds,
  };
}
