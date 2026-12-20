import { DEFAULT_GLOBAL_SHORTCUT } from './desktopTypes.ts';

export interface ShortcutValidationResult {
  valid: boolean;
  accelerator: string;
  displayLabel: string;
  error: string | null;
}

const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'CommandOrControl',
  control: 'CommandOrControl',
  cmdorctrl: 'CommandOrControl',
  commandorcontrol: 'CommandOrControl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  super: 'Super',
  meta: 'Super',
  win: 'Super',
  command: 'CommandOrControl',
};

const MODIFIER_ORDER = ['CommandOrControl', 'Alt', 'Shift', 'Super'] as const;

const KEY_ALIASES: Record<string, string> = {
  ' ': 'Space',
  spacebar: 'Space',
  space: 'Space',
  esc: 'Escape',
  escape: 'Escape',
  enter: 'Return',
  return: 'Return',
  up: 'Up',
  arrowup: 'Up',
  down: 'Down',
  arrowdown: 'Down',
  left: 'Left',
  arrowleft: 'Left',
  right: 'Right',
  arrowright: 'Right',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  plus: 'Plus',
  minus: '-',
  '/': '/',
  '\\': '\\',
  ';': ';',
  "'": "'",
  ',': ',',
  '.': '.',
  '`': '`',
  '[': '[',
  ']': ']',
};

const VALID_SINGLE_KEYS = new Set<string>([
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
  ...Array.from({ length: 10 }, (_, i) => String(i)),
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
  'Space',
  'Escape',
  'Return',
  'Tab',
  'Up',
  'Down',
  'Left',
  'Right',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Plus',
  '-',
  '/',
  '\\',
  ';',
  "'",
  ',',
  '.',
  '`',
  '[',
  ']',
]);

// Common OS-reserved, clipboard, or system-critical shortcuts that AUDIO must never steal.
const RESERVED_ACCELERATORS = new Set<string>([
  'Alt+F4',
  'Alt+Tab',
  'Alt+Shift+Tab',
  'Alt+Escape',
  'CommandOrControl+Alt+Delete',
  'CommandOrControl+Shift+Escape',
  'CommandOrControl+Escape',
  'CommandOrControl+C',
  'CommandOrControl+V',
  'CommandOrControl+X',
  'CommandOrControl+Z',
  'CommandOrControl+Y',
  'CommandOrControl+A',
  'CommandOrControl+S',
  'CommandOrControl+W',
  'CommandOrControl+Q',
  'CommandOrControl+Tab',
  'CommandOrControl+Shift+Tab',
  'Super+L',
  'Super+D',
  'Super+E',
  'Super+R',
  'Super+Tab',
]);

function normalizePrimaryKey(token: string): string | null {
  const lower = token.toLowerCase();
  if (lower in KEY_ALIASES) {
    return KEY_ALIASES[lower];
  }
  if (/^[a-z]$/i.test(token)) {
    return token.toUpperCase();
  }
  if (/^[0-9]$/.test(token)) {
    return token;
  }
  if (/^f([1-9]|1[0-2])$/i.test(token)) {
    return token.toUpperCase();
  }
  return null;
}

export function formatAcceleratorForWindows(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => {
      if (part === 'CommandOrControl') return 'Ctrl';
      if (part === 'Super') return 'Win';
      if (part === 'Return') return 'Enter';
      return part;
    })
    .join(' + ');
}

export function validateAndNormalizeShortcut(
  rawInput: unknown
): ShortcutValidationResult {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      accelerator: '',
      displayLabel: '',
      error: 'Shortcut must be a text combination like Ctrl + Shift + Space.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 64) {
    return {
      valid: false,
      accelerator: '',
      displayLabel: '',
      error: 'Enter a valid shortcut combination such as Ctrl + Shift + Space.',
    };
  }

  const parts = trimmed
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return {
      valid: false,
      accelerator: '',
      displayLabel: '',
      error: 'Include at least one modifier key (Ctrl, Alt, or Shift) with a primary key.',
    };
  }

  const modifiers = new Set<string>();
  const primaryKeys: string[] = [];

  for (const part of parts) {
    const alias = MODIFIER_ALIASES[part.toLowerCase()];
    if (alias) {
      modifiers.add(alias);
      continue;
    }
    const key = normalizePrimaryKey(part);
    if (!key || !VALID_SINGLE_KEYS.has(key)) {
      return {
        valid: false,
        accelerator: '',
        displayLabel: '',
        error: `Unsupported key "${part}" in global shortcut.`,
      };
    }
    primaryKeys.push(key);
  }

  if (modifiers.size === 0 || primaryKeys.length !== 1) {
    return {
      valid: false,
      accelerator: '',
      displayLabel: '',
      error: 'Use one or more modifier keys plus exactly one primary key.',
    };
  }

  const primaryKey = primaryKeys[0];
  // Require Ctrl/Alt/Super alongside Shift-only letters/numbers so normal typing is never blocked.
  const onlyShift = modifiers.size === 1 && modifiers.has('Shift');
  if (onlyShift && !/^F([1-9]|1[0-2])$/.test(primaryKey)) {
    return {
      valid: false,
      accelerator: '',
      displayLabel: '',
      error: 'Shift alone interferes with typing. Add Ctrl or Alt (e.g., Ctrl + Shift + Space).',
    };
  }

  const orderedModifiers = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  const accelerator = [...orderedModifiers, primaryKey].join('+');

  if (RESERVED_ACCELERATORS.has(accelerator)) {
    return {
      valid: false,
      accelerator,
      displayLabel: formatAcceleratorForWindows(accelerator),
      error: `${formatAcceleratorForWindows(accelerator)} is reserved by Windows or standard editing shortcuts.`,
    };
  }

  return {
    valid: true,
    accelerator,
    displayLabel: formatAcceleratorForWindows(accelerator),
    error: null,
  };
}

export function sanitizePersistedShortcut(raw: unknown): string {
  const result = validateAndNormalizeShortcut(raw);
  return result.valid ? result.accelerator : DEFAULT_GLOBAL_SHORTCUT;
}
