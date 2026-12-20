import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  AI_PROVIDERS,
  getProviderById,
  isLiveProviderId,
  type LiveProviderId,
  type ProviderId,
  type ProviderStatusDTO,
} from '../services/ai';

interface ProviderSelectorProps {
  value: ProviderId;
  onChange: (providerId: ProviderId) => void;
  openAIConfigured?: boolean;
  providerStatuses?: Partial<Record<LiveProviderId, ProviderStatusDTO>>;
  direction?: 'up' | 'down';
  align?: 'left' | 'right';
}

export function ProviderSelector({
  value,
  onChange,
  openAIConfigured = false,
  providerStatuses,
  direction = 'down',
  align = 'left',
}: ProviderSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const active = getProviderById(value);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const positionClasses =
    direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2';
  const alignClasses = align === 'right' ? 'right-0' : 'left-0';

  return (
    <div ref={containerRef} className="relative inline-block shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select AI provider, currently ${active.vendor} ${active.name}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-border-strong)] text-xs text-[var(--audio-ink-secondary)] audio-panel-transition whitespace-nowrap shrink-0"
      >
        <span className="font-medium text-[var(--audio-ink)]">{active.name}</span>
        <span className="text-[var(--audio-ink-muted)]" aria-hidden="true">
          ·
        </span>
        <span className="text-[var(--audio-ink-muted)] hidden sm:inline">{active.vendor}</span>
        <ChevronDown
          size={13}
          strokeWidth={1.6}
          className={`text-[var(--audio-ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="AI providers"
          className={`absolute z-40 w-[274px] ${positionClasses} ${alignClasses} rounded-lg border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] audio-window-shadow py-1.5`}
        >
          <div className="px-3 py-1.5 border-b border-[var(--audio-border)]/70">
            <p className="text-[11px] font-medium text-[var(--audio-ink-muted)]">
              Provider selection
            </p>
          </div>
          {AI_PROVIDERS.map((provider) => {
            const isSelected = provider.id === value;
            const live = isLiveProviderId(provider.id);
            const isConfigured = isLiveProviderId(provider.id)
              ? providerStatuses?.[provider.id]?.configured ??
                (provider.id === 'openai' ? openAIConfigured : false)
              : false;
            const statusText = live
              ? isConfigured
                ? 'Live API connected'
                : 'Add API key in Settings'
              : 'Sample responses · Not connected';

            return (
              <button
                key={provider.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(provider.id);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 flex items-start justify-between gap-2.5 audio-panel-transition ${
                  isSelected
                    ? 'bg-[var(--audio-surface-subtle)] text-[var(--audio-ink)]'
                    : 'text-[var(--audio-ink-secondary)] hover:bg-[var(--audio-surface-subtle)]/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] leading-snug">
                    <span className="font-medium text-[var(--audio-ink)]">{provider.name}</span>
                    <span className="text-[var(--audio-ink-muted)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[var(--audio-ink-muted)]">{provider.vendor}</span>
                  </div>
                  <p
                    className={`text-[11px] mt-0.5 leading-snug ${
                      isConfigured
                        ? 'text-[var(--audio-accent)] font-medium'
                        : 'text-[var(--audio-ink-muted)]'
                    }`}
                  >
                    {statusText}
                  </p>
                </div>
                {isSelected && (
                  <Check size={14} strokeWidth={1.75} className="shrink-0 mt-0.5 text-[var(--audio-accent)]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
