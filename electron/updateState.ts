import type { UpdateState, UpdateStatusSnapshot } from './desktopTypes.ts';

export const UPDATE_CHECK_INITIAL_DELAY_MS = 10_000;
export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours (avoids excessive GitHub API requests)
export const MAX_RELEASE_NOTES_CHARS = 800;

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export function parseSemver(raw: string): SemverParts | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

export function compareSemver(a: string, b: string): number | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return null;
  }
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const comparison = compareSemver(candidate, current);
  return comparison !== null && comparison > 0;
}

export function tagMatchesPackageVersion(tag: string, packageVersion: string): boolean {
  const normalizedTag = tag.trim().replace(/^v/i, '');
  const normalizedPkg = packageVersion.trim().replace(/^v/i, '');
  return parseSemver(normalizedTag) !== null && normalizedTag === normalizedPkg;
}

export function sanitizeReleaseNotes(rawNotes: unknown): string | null {
  if (!rawNotes) {
    return null;
  }

  let combined = '';
  if (typeof rawNotes === 'string') {
    combined = rawNotes;
  } else if (Array.isArray(rawNotes)) {
    combined = rawNotes
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (typeof entry === 'object' && entry !== null) {
          const note = (entry as { note?: unknown }).note;
          return typeof note === 'string' ? note : '';
        }
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  } else {
    return null;
  }

  // Strip HTML tags and script/style blocks safely so release notes are strictly plain text.
  const stripped = combined
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!stripped) {
    return null;
  }
  return stripped.length > MAX_RELEASE_NOTES_CHARS
    ? `${stripped.slice(0, MAX_RELEASE_NOTES_CHARS - 1).trimEnd()}…`
    : stripped;
}

export function formatUpdaterError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unable to check for updates right now.';
  const lower = raw.toLowerCase();

  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('err_name_not_resolved') ||
    lower.includes('network')
  ) {
    return 'Unable to reach GitHub Releases. Check your internet connection and try again.';
  }

  if (
    lower.includes('404') ||
    lower.includes('cannot find latest.yml') ||
    lower.includes('no published versions')
  ) {
    return 'No published Windows release metadata was found on GitHub yet.';
  }

  if (lower.includes('sha512') || lower.includes('checksum') || lower.includes('integrity')) {
    return 'Update verification failed (checksum mismatch). The download was discarded for safety.';
  }

  if (lower.includes('signature') || lower.includes('authenticode')) {
    return 'Update signature could not be verified. The download was discarded for safety.';
  }

  if (lower.includes('rate limit') || lower.includes('403')) {
    return 'GitHub temporarily rate-limited update checks. Please try again later.';
  }

  if (lower.includes('invalid') && (lower.includes('yaml') || lower.includes('yml') || lower.includes('metadata'))) {
    return 'Release metadata on GitHub could not be read. Try again later or download manually.';
  }

  return 'Could not complete the update check. You can retry or download the latest release from GitHub.';
}

export function deriveCapabilityFlags(
  state: UpdateState,
  supported: boolean
): Pick<UpdateStatusSnapshot, 'canCheck' | 'canDownload' | 'canInstall'> {
  if (!supported) {
    return { canCheck: false, canDownload: false, canInstall: false };
  }
  return {
    canCheck: state !== 'checking' && state !== 'downloading',
    canDownload: state === 'available' || state === 'error',
    canInstall: state === 'downloaded',
  };
}

export function createInitialUpdateStatus(options: {
  currentVersion: string;
  supported: boolean;
  unsupportedReason?: string | null;
}): UpdateStatusSnapshot {
  const unsupportedReason = options.supported
    ? null
    : (options.unsupportedReason ?? 'Automatic updates run in packaged Windows builds.');
  return {
    state: 'idle',
    currentVersion: options.currentVersion,
    availableVersion: null,
    releaseName: null,
    releaseNotes: null,
    downloadPercent: 0,
    bytesPerSecond: 0,
    transferredBytes: 0,
    totalBytes: 0,
    lastCheckedAt: null,
    dismissedVersion: null,
    errorMessage: null,
    supported: options.supported,
    unsupportedReason,
    ...deriveCapabilityFlags('idle', options.supported),
  };
}

export function transitionUpdateStatus(
  prev: UpdateStatusSnapshot,
  patch: Partial<Omit<UpdateStatusSnapshot, 'canCheck' | 'canDownload' | 'canInstall'>>
): UpdateStatusSnapshot {
  const nextState = patch.state ?? prev.state;
  const supported = patch.supported ?? prev.supported;
  const merged: UpdateStatusSnapshot = {
    ...prev,
    ...patch,
    state: nextState,
    supported,
    ...deriveCapabilityFlags(nextState, supported),
  };
  // Allow downloading only when a newer version is actually known.
  if (merged.state === 'error' && !merged.availableVersion) {
    merged.canDownload = false;
  }
  return merged;
}
