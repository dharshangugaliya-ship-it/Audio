import { Download, RotateCw, X } from 'lucide-react';
import type { UpdateStatusSnapshot } from '../types/desktop';

interface UpdateNoticeBannerProps {
  updateStatus: UpdateStatusSnapshot;
  hidden?: boolean;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onDismissUpdate: () => void;
}

export function UpdateNoticeBanner({
  updateStatus,
  hidden = false,
  onDownloadUpdate,
  onInstallUpdate,
  onDismissUpdate,
}: UpdateNoticeBannerProps) {
  if (hidden) {
    return null;
  }

  const showAvailable =
    updateStatus.state === 'available' &&
    Boolean(updateStatus.availableVersion) &&
    updateStatus.dismissedVersion !== updateStatus.availableVersion;
  const showDownloaded = updateStatus.state === 'downloaded';

  if (!showAvailable && !showDownloaded) {
    return null;
  }

  const versionLabel = updateStatus.availableVersion ? `v${updateStatus.availableVersion}` : 'update';

  return (
    <div
      role="status"
      data-testid="desktop-update-banner"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[min(calc(100%-24px),440px)] rounded-md border border-[var(--audio-border-strong)]/70 bg-[var(--audio-surface)] px-3.5 py-2.5 audio-window-shadow flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-[var(--audio-ink)] truncate">
          {showDownloaded
            ? `AUDIO ${versionLabel} ready to install`
            : `AUDIO ${versionLabel} available`}
        </p>
        <p className="text-[11px] text-[var(--audio-ink-muted)] truncate">
          {showDownloaded
            ? 'Restart whenever you are ready.'
            : 'Download now or remind yourself later.'}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {showDownloaded ? (
          <button
            type="button"
            onClick={onInstallUpdate}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[11.5px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
          >
            <RotateCw size={12} strokeWidth={1.6} />
            <span>Restart &amp; install</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onDownloadUpdate}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[11.5px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
            >
              <Download size={12} strokeWidth={1.6} />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onDismissUpdate}
              aria-label="Remind me later"
              className="w-6 h-6 rounded text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
            >
              <X size={13} strokeWidth={1.6} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
