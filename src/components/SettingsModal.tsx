import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, KeyRound, RotateCcw, Trash2, X } from 'lucide-react';
import {
  AI_PROVIDERS,
  OpenAIClientError,
  removeOpenAIKey,
  saveAndValidateOpenAIKey,
  type OpenAIProviderStatus,
  type ProviderId,
} from '../services/ai';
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
  openAIStatus: OpenAIProviderStatus;
  onOpenAIStatusChange: (status: OpenAIProviderStatus) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onResetSamples: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  preferences,
  openAIStatus,
  onOpenAIStatusChange,
  onUpdatePreferences,
  onResetSamples,
  onClose,
}: SettingsModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      // Never retain typed credentials in component state when modal closes.
      setApiKeyInput('');
      setKeyFeedback(null);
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

  async function handleSaveKey(event: FormEvent) {
    event.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setKeyFeedback({
        kind: 'error',
        message: 'Paste your OpenAI API key before validating.',
      });
      return;
    }

    setKeyBusy(true);
    setKeyFeedback(null);
    try {
      const updated = await saveAndValidateOpenAIKey(trimmed);
      setApiKeyInput('');
      onOpenAIStatusChange(updated);
      setKeyFeedback({
        kind: 'success',
        message: `Validated and active (${updated.maskedHint ?? 'configured'}).`,
      });
    } catch (error) {
      const message =
        error instanceof OpenAIClientError
          ? error.message
          : 'Unable to validate this key right now. Please retry.';
      setKeyFeedback({ kind: 'error', message });
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleRemoveKey() {
    setKeyBusy(true);
    setKeyFeedback(null);
    try {
      const updated = await removeOpenAIKey();
      setApiKeyInput('');
      onOpenAIStatusChange(updated);
      setKeyFeedback({
        kind: 'success',
        message: updated.configured
          ? 'Session override cleared. Server environment key remains active.'
          : 'OpenAI API key removed from server session memory.',
      });
    } catch (error) {
      const message =
        error instanceof OpenAIClientError
          ? error.message
          : 'Could not remove the key right now.';
      setKeyFeedback({ kind: 'error', message });
    } finally {
      setKeyBusy(false);
    }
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
              Display preferences saved locally · API keys held on server only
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
              OpenAI API configuration
            </h3>

            <div className="rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] p-4 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound size={14} strokeWidth={1.6} className="text-[var(--audio-accent)] shrink-0" />
                  <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">
                    OpenAI · GPT
                  </p>
                </div>
                <span
                  data-testid="openai-status-label"
                  className={`text-[12px] whitespace-nowrap ${
                    openAIStatus.configured
                      ? 'text-[var(--audio-accent)] font-medium'
                      : 'text-[var(--audio-ink-muted)]'
                  }`}
                >
                  {openAIStatus.configured
                    ? `Configured · ${openAIStatus.maskedHint ?? '••••'}`
                    : 'Not configured'}
                </span>
              </div>

              {openAIStatus.configured && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--audio-ink-muted)]">
                  <span>
                    Source: {openAIStatus.source === 'env' ? 'Server environment' : 'Server session memory'}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    Model: <span className="audio-mono">{openAIStatus.model}</span>
                  </span>
                  {openAIStatus.source === 'runtime' && (
                    <button
                      type="button"
                      disabled={keyBusy}
                      onClick={handleRemoveKey}
                      className="inline-flex items-center gap-1 text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] audio-panel-transition disabled:opacity-50"
                    >
                      <Trash2 size={12} strokeWidth={1.6} />
                      <span>Remove key</span>
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSaveKey} className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="openai-api-key-input" className="sr-only">
                  OpenAI API key
                </label>
                <input
                  id="openai-api-key-input"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={apiKeyInput}
                  onChange={(event) => setApiKeyInput(event.target.value)}
                  placeholder={
                    openAIStatus.configured
                      ? 'Enter a new key to update…'
                      : 'Enter OpenAI API key (sk-…)'
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface)] focus:border-[var(--audio-border-strong)] focus:outline-none text-[13px] text-[var(--audio-ink)] placeholder:text-[var(--audio-ink-muted)]"
                />
                <button
                  type="submit"
                  disabled={keyBusy || !apiKeyInput.trim()}
                  className="px-4 py-2 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12.5px] font-medium hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed audio-panel-transition whitespace-nowrap shrink-0"
                >
                  {keyBusy ? 'Validating…' : 'Validate & save'}
                </button>
              </form>

              {keyFeedback && (
                <div
                  role="status"
                  className={`flex items-start gap-2 text-[12px] leading-relaxed ${
                    keyFeedback.kind === 'success'
                      ? 'text-[var(--audio-accent)]'
                      : 'text-[var(--audio-ink)]'
                  }`}
                >
                  {keyFeedback.kind === 'success' && (
                    <Check size={14} strokeWidth={1.8} className="shrink-0 mt-0.5" />
                  )}
                  <span>{keyFeedback.message}</span>
                </div>
              )}

              <p className="text-[11.5px] text-[var(--audio-ink-muted)] leading-relaxed">
                Keys are validated through the server and held strictly in server memory. They are never stored in browser storage, logged, or returned in full.
              </p>
            </div>
          </section>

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
              AI providers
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
              {AI_PROVIDERS.map((provider) => {
                const statusLabel =
                  provider.id === 'openai'
                    ? openAIStatus.configured
                      ? 'Connected'
                      : 'Key required'
                    : 'Not connected';

                return (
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
                    <span
                      className={`text-[11.5px] whitespace-nowrap shrink-0 pt-0.5 ${
                        provider.id === 'openai' && openAIStatus.configured
                          ? 'text-[var(--audio-accent)] font-medium'
                          : 'text-[var(--audio-ink-muted)]'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                );
              })}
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
