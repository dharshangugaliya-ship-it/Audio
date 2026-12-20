import type {
  DesktopMode,
  DesktopNotificationPayload,
  DesktopSettings,
} from './desktopTypes.ts';
import { validateAndNormalizeShortcut } from './shortcutUtils.ts';
import { isDesktopMode } from './windowState.ts';

const MAX_NOTIFICATION_TITLE_CHARS = 120;
const MAX_NOTIFICATION_BODY_CHARS = 240;

const ALLOWED_SETTINGS_KEYS = new Set<keyof DesktopSettings>([
  'alwaysOnTop',
  'globalShortcut',
  'minimizeToTrayOnClose',
  'launchOnStartup',
  'notificationsEnabled',
  'showInTaskbarWhenCompact',
]);

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function isTrustedSenderUrl(
  senderUrl: string | undefined,
  allowedOrigins: readonly string[]
): boolean {
  if (!senderUrl || typeof senderUrl !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(senderUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return allowedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

export function validateModePayload(raw: unknown): ValidationResult<DesktopMode> {
  if (!isDesktopMode(raw)) {
    return {
      ok: false,
      error: 'Invalid desktop window mode.',
    };
  }
  return { ok: true, value: raw };
}

export function validateSettingsPatchPayload(
  raw: unknown
): ValidationResult<Partial<DesktopSettings>> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'Settings update must be a plain object.',
    };
  }

  const record = raw as Record<string, unknown>;
  const patch: Partial<DesktopSettings> = {};

  for (const key of Object.keys(record)) {
    if (!ALLOWED_SETTINGS_KEYS.has(key as keyof DesktopSettings)) {
      return {
        ok: false,
        error: `Unsupported desktop setting: ${key}.`,
      };
    }

    const value = record[key];
    if (key === 'globalShortcut') {
      const check = validateAndNormalizeShortcut(value);
      if (!check.valid) {
        return {
          ok: false,
          error: check.error ?? 'Invalid global shortcut.',
        };
      }
      patch.globalShortcut = check.accelerator;
      continue;
    }

    if (typeof value !== 'boolean') {
      return {
        ok: false,
        error: `Setting "${key}" must be a boolean.`,
      };
    }

    if (key === 'alwaysOnTop') patch.alwaysOnTop = value;
    else if (key === 'minimizeToTrayOnClose') patch.minimizeToTrayOnClose = value;
    else if (key === 'launchOnStartup') patch.launchOnStartup = value;
    else if (key === 'notificationsEnabled') patch.notificationsEnabled = value;
    else if (key === 'showInTaskbarWhenCompact') patch.showInTaskbarWhenCompact = value;
  }

  return { ok: true, value: patch };
}

function stripControlChars(input: string): string {
  // Remove non-printable ASCII control characters except space/newline collapse.
  return input.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function validateNotificationPayload(
  raw: unknown
): ValidationResult<DesktopNotificationPayload> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'Notification payload must be a plain object.',
    };
  }

  const record = raw as Record<string, unknown>;
  if (typeof record.title !== 'string' || typeof record.body !== 'string') {
    return {
      ok: false,
      error: 'Notification title and body must be strings.',
    };
  }

  const title = stripControlChars(record.title).slice(0, MAX_NOTIFICATION_TITLE_CHARS);
  const body = stripControlChars(record.body).slice(0, MAX_NOTIFICATION_BODY_CHARS);

  if (!title || !body) {
    return {
      ok: false,
      error: 'Notification title and body cannot be empty.',
    };
  }

  return {
    ok: true,
    value: { title, body },
  };
}
