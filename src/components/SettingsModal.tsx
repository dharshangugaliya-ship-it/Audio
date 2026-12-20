import { useEffect, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AI_PROVIDERS, type ProviderId } from '../services/ai';
import {
  PLAYBACK_SPEED_OPTIONS,
  type AnswerDisplayMode,
  type PlaybackSpeed,
  type ReadingScale,
  type ThemeMode,
  type UserPreferences,
} from '../types/audio';

interface SettingsModalProps {
  open: boolean;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onResetSamples: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  preferences,
  onUpdatePreferences,
  onResetSamples,
  onClose,
}: SettingsModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-settings-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-[600px] max-h-[90vh] flex flex-col rounded-lg border border-[var(--audio-border-strong)]/60 bg-[var(--audio-surface)] audio-window-shadow overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--audio-border)]">
          <div>
            <h2
              id="audio-settings-title"
              className="audio-serif text-[26px] font-medium leading-none text-[var(--audio-ink)]"
            >
              Preferences
            </h2>
            <p className="text-[12px] text-[var(--audio-ink-muted)] mt-1.5">
              Saved locally in this browser · No external API connections
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto audio-scroll px-6 py-5 space-y-7">
          <section className="space-y-4">
            <h3 className="text-[12px] font-medium text-[var(--audio-ink-muted)] pb-2 border-b border-[var(--audio-border)]/70">
              Reading surface
            </h3>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">Theme</p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Switch between warm white paper and soft black ink.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)] shrink-0 self-start sm:self-auto">
                {(
                  [
                    { id: 'warm', label: 'Warm white' },
                    { id: 'dark', label: 'Soft black' },
                  ] as { id: ThemeMode; label: string }[]
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={preferences.theme === option.id}
                    onClick={() => onUpdatePreferences({ theme: option.id })}
                    className={`px-3 py-1.5 rounded text-[12px] font-medium whitespace-nowrap audio-panel-transition ${
                      preferences.theme === option.id
                        ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                        : 'border border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">Reading size</p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Adjust prose scale for extended answers.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)] shrink-0 self-start sm:self-auto">
                {(
                  [
                    { id: 'standard', label: 'Standard' },
                    { id: 'comfortable', label: 'Comfortable' },
                  ] as { id: ReadingScale; label: string }[]
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={preferences.readingScale === option.id}
                    onClick={() => onUpdatePreferences({ readingScale: option.id })}
                    className={`px-3 py-1.5 rounded text-[12px] font-medium whitespace-nowrap audio-panel-transition ${
                      preferences.readingScale === option.id
                        ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                        : 'border border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">Default answer view</p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Open new responses as summaries or fully expanded.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)] shrink-0 self-start sm:self-auto">
                {(
                  [
                    { id: 'summary', label: 'Summary first' },
                    { id: 'full', label: 'Expanded' },
                  ] as { id: AnswerDisplayMode; label: string }[]
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={preferences.defaultAnswerView === option.id}
                    onClick={() => onUpdatePreferences({ defaultAnswerView: option.id })}
                    className={`px-3 py-1.5 rounded text-[12px] font-medium whitespace-nowrap audio-panel-transition ${
                      preferences.defaultAnswerView === option.id
                        ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                        : 'border border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-[12px] font-medium text-[var(--audio-ink-muted)] pb-2 border-b border-[var(--audio-border)]/70">
              Speech and reading pace
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p id="audio-auto-speech-label" className="text-[13.5px] font-medium text-[var(--audio-ink)]">
                  Automatic speech
                </p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Saved preference for when speech engines are connected.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.autoSpeech}
                aria-labelledby="audio-auto-speech-label"
                onClick={() => onUpdatePreferences({ autoSpeech: !preferences.autoSpeech })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border audio-panel-transition ${
                  preferences.autoSpeech
                    ? 'bg-[var(--audio-ink)] border-[var(--audio-ink)]'
                    : 'bg-[var(--audio-surface-subtle)] border-[var(--audio-border-strong)]/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                    preferences.autoSpeech
                      ? 'translate-x-[22px] bg-[var(--audio-surface)]'
                      : 'translate-x-[3px] bg-[var(--audio-ink-muted)]'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="audio-settings-speed"
                  className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
                >
                  Reading speed
                </label>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Default pace applied to audio playback controls.
                </p>
              </div>
              <select
                id="audio-settings-speed"
                value={preferences.readingSpeed}
                onChange={(event) =>
                  onUpdatePreferences({ readingSpeed: event.target.value as PlaybackSpeed })
                }
                className="audio-mono text-[12.5px] text-[var(--audio-ink)] bg-[var(--audio-surface-elevated)] border border-[var(--audio-border)] rounded-md px-3 py-1.5 focus:border-[var(--audio-border-strong)] focus:outline-none self-start sm:self-auto"
              >
                {PLAYBACK_SPEED_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-[12px] font-medium text-[var(--audio-ink-muted)] pb-2 border-b border-[var(--audio-border)]/70">
              Official AI providers
            </h3>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="audio-settings-provider"
                  className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
                >
                  Default provider
                </label>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Pre-selected provider when opening AUDIO.
                </p>
              </div>
              <select
                id="audio-settings-provider"
                value={preferences.defaultProviderId}
                onChange={(event) =>
                  onUpdatePreferences({ defaultProviderId: event.target.value as ProviderId })
                }
                className="text-[12.5px] text-[var(--audio-ink)] bg-[var(--audio-surface-elevated)] border border-[var(--audio-border)] rounded-md px-3 py-1.5 focus:border-[var(--audio-border-strong)] focus:outline-none self-start sm:self-auto"
              >
                {AI_PROVIDERS.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.vendor} · {provider.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-[var(--audio-border)]/70 pt-1">
              {AI_PROVIDERS.map((provider) => (
                <div key={provider.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--audio-ink)]">
                      {provider.vendor}
                      <span className="mx-1.5 text-[var(--audio-ink-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span>{provider.name}</span>
                    </p>
                    <p className="text-[12px] text-[var(--audio-ink-muted)] mt-0.5 leading-relaxed">
                      {provider.description}
                    </p>
                  </div>
                  <span className="text-[11.5px] text-[var(--audio-ink-muted)] whitespace-nowrap shrink-0 pt-0.5">
                    Not connected
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-[var(--audio-border)] bg-[var(--audio-surface-subtle)]/50">
          <button
            type="button"
            onClick={onResetSamples}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap"
          >
            <RotateCcw size={13} strokeWidth={1.6} />
            <span>Reset sample threads</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12.5px] font-medium hover:opacity-85 audio-panel-transition whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
