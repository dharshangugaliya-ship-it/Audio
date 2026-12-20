import { Loader2 } from 'lucide-react';
import {
  SUMMARY_MODE_OPTIONS,
  type StructuredSummary,
  type SummaryMode,
} from '../services/summarization';

interface SummaryControlsBarProps {
  activeMode: SummaryMode | null;
  cachedSummaries?: Partial<Record<SummaryMode, StructuredSummary>>;
  loadingMode: SummaryMode | null;
  onSelectMode: (mode: SummaryMode) => void;
}

export function SummaryControlsBar({
  activeMode,
  cachedSummaries,
  loadingMode,
  onSelectMode,
}: SummaryControlsBarProps) {
  return (
    <div
      role="tablist"
      aria-label="Summary view controls"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-1 mb-5 border-b border-[var(--audio-border)]/70"
    >
      {SUMMARY_MODE_OPTIONS.map((option) => {
        const isActive = activeMode === option.id && loadingMode === null;
        const isLoadingThis = loadingMode === option.id;
        const isCached = Boolean(cachedSummaries?.[option.id]);

        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-busy={isLoadingThis}
            disabled={loadingMode !== null}
            title={
              isCached
                ? `${option.description} (cached)`
                : option.description
            }
            onClick={() => onSelectMode(option.id)}
            className={`relative pb-1 inline-flex items-center gap-1.5 text-[12px] border-b-[1.5px] audio-panel-transition whitespace-nowrap shrink-0 disabled:cursor-wait ${
              isActive || isLoadingThis
                ? 'border-[var(--audio-accent)] text-[var(--audio-ink)] font-medium'
                : 'border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
            }`}
          >
            {isLoadingThis && (
              <Loader2
                size={11}
                strokeWidth={1.8}
                aria-hidden="true"
                className="animate-spin text-[var(--audio-accent)]"
              />
            )}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
