import { Check, Download, RefreshCw, RotateCw } from 'lucide-react';
import type { UpdateStatusSnapshot } from '../types/desktop';

interface DesktopUpdateSectionProps {
  updateStatus: UpdateStatusSnapshot;
  onCheckForUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onDismissUpdate: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 MB';
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCheckedAt(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getStatusHeadline(status: UpdateStatusSnapshot): string {
  switch (status.state) {
    case 'checking':
      return 'Checking GitHub Releases…';
    case 'up-to-date':
      return 'AUDIO is up to date';
    case 'available':
      return status.availableVersion
        ? `Version ${status.availableVersion} is available`
        : 'A new version is available';
    case 'downloading':
      return status.availableVersion
        ? `Downloading version ${status.availableVersion}…`
        : 'Downloading update…';
    case 'downloaded':
      return status.availableVersion
        ? `Version ${status.availableVersion} is ready to restart`
        : 'Update is ready to restart';
    case 'error':
      return 'Update check failed';
    default:
      return status.supported
        ? 'Checks GitHub Releases automatically every 4 hours.'
        : (status.unsupportedReason ?? 'Automatic updates run in packaged Windows builds.');
  }
}

export function DesktopUpdateSection({
  updateStatus,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onDismissUpdate,
}: DesktopUpdateSectionProps) {
  const checkedAtLabel = formatCheckedAt(updateStatus.lastCheckedAt);
  const isChecking = updateStatus.state === 'checking';
  const isDownloading = updateStatus.state === 'downloading';
  const isUpToDate = updateStatus.state === 'up-to-date';
  const isAvailable = updateStatus.state === 'available';
  const isDownloaded = updateStatus.state === 'downloaded';
  const isError = updateStatus.state === 'error';
  const canDismiss = isAvailable && updateStatus.dismissedVersion !== updateStatus.availableVersion;

  return (
    <div
      data-testid="desktop-update-section"
      className="pt-4 border-t border-[var(--audio-border)]/70 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">Updates</p>
            <span className="audio-mono text-[11.5px] text-[var(--audio-ink-muted)]">
              v{updateStatus.currentVersion}
            </span>
          </div>
          <p
            data-testid="desktop-update-status"
            className={`text-[12px] leading-relaxed flex items-center gap-1.5 ${
              isUpToDate || isAvailable || isDownloaded
                ? 'text-[var(--audio-accent)]'
                : 'text-[var(--audio-ink-muted)]'
            }`}
          >
            {isUpToDate && <Check size={13} strokeWidth={1.8} className="shrink-0" />}
            <span>{getStatusHeadline(updateStatus)}</span>
          </p>
          {checkedAtLabel && !isChecking && !isDownloading && (
            <p className="text-[11px] text-[var(--audio-ink-muted)]">
              Last checked at {checkedAtLabel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAvailable && updateStatus.canDownload && (
            <button
              type="button"
              data-testid="desktop-update-download"
              onClick={onDownloadUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
            >
              <Download size={13} strokeWidth={1.6} />
              <span>Download update</span>
            </button>
          )}

          {isDownloaded && updateStatus.canInstall && (
            <button
              type="button"
              data-testid="desktop-update-install"
              onClick={onInstallUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
            >
              <RotateCw size={13} strokeWidth={1.6} />
              <span>Restart &amp; install</span>
            </button>
          )}

          {canDismiss && (
            <button
              type="button"
              data-testid="desktop-update-dismiss"
              onClick={onDismissUpdate}
              className="px-3 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] text-[12px] text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:border-[var(--audio-border-strong)] audio-panel-transition whitespace-nowrap"
            >
              Remind me later
            </button>
          )}

          {isError && updateStatus.canDownload && (
            <button
              type="button"
              onClick={onDownloadUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
            >
              <Download size={13} strokeWidth={1.6} />
              <span>Retry download</span>
            </button>
          )}

          {!isDownloaded && (
            <button
              type="button"
              data-testid="desktop-update-check"
              disabled={!updateStatus.canCheck}
              onClick={onCheckForUpdates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] text-[12px] font-medium text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:border-[var(--audio-border-strong)] disabled:opacity-45 disabled:cursor-not-allowed audio-panel-transition whitespace-nowrap"
            >
              <RefreshCw
                size={13}
                strokeWidth={1.6}
                className={isChecking ? 'animate-spin' : undefined}
              />
              <span>{isChecking ? 'Checking…' : 'Check for updates'}</span>
            </button>
          )}
        </div>
      </div>

      {isDownloading && (
        <div className="space-y-1.5" role="status">
          <div className="h-1.5 w-full rounded-full bg-[var(--audio-surface-subtle)] border border-[var(--audio-border)]/60 overflow-hidden">
            <div
              className="h-full bg-[var(--audio-accent)] transition-[width] duration-150"
              style={{ width: `${Math.max(2, Math.min(100, updateStatus.downloadPercent))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--audio-ink-muted)] audio-mono">
            <span>{updateStatus.downloadPercent}%</span>
            <span>
              {updateStatus.totalBytes > 0
                ? `${formatBytes(updateStatus.transferredBytes)} / ${formatBytes(updateStatus.totalBytes)}`
                : 'Preparing package…'}
            </span>
          </div>
        </div>
      )}

      {isError && updateStatus.errorMessage && (
        <p
          role="alert"
          data-testid="desktop-update-error"
          className="text-[12px] text-[var(--audio-ink)] leading-relaxed rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] px-3 py-2"
        >
          {updateStatus.errorMessage}
        </p>
      )}

      {(isAvailable || isDownloaded) && updateStatus.releaseNotes && (
        <div className="rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] px-3 py-2.5 space-y-1">
          <p className="text-[11px] font-medium text-[var(--audio-ink-muted)]">
            {updateStatus.releaseName ?? `AUDIO v${updateStatus.availableVersion ?? ''}`} notes
          </p>
          <p className="text-[12px] text-[var(--audio-ink-secondary)] leading-relaxed whitespace-pre-line">
            {updateStatus.releaseNotes}
          </p>
        </div>
      )}
    </div>
  );
}
