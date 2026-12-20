import { X } from 'lucide-react';
import type { InlineNotice } from '../types/audio';

interface InlineNoticeBarProps {
  notice: InlineNotice;
  onDismiss: () => void;
}

export function InlineNoticeBar({ notice, onDismiss }: InlineNoticeBarProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)] text-[var(--audio-ink-secondary)]"
    >
      <div className="min-w-0 text-[12px] leading-relaxed">
        <span className="font-medium text-[var(--audio-ink)]">{notice.title}</span>
        <span className="mx-1.5 text-[var(--audio-ink-muted)]" aria-hidden="true">
          ·
        </span>
        <span>{notice.detail}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="p-0.5 rounded text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] shrink-0 audio-panel-transition"
      >
        <X size={14} strokeWidth={1.6} />
      </button>
    </div>
  );
}
