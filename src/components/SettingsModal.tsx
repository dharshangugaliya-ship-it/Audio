import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, KeyRound, RotateCcw, Trash2, X } from 'lucide-react';
import {
  AI_PROVIDERS,
  ProviderClientError,
  removeProviderKey,
  saveAndValidateProviderKey,
  updateProviderModel,
  type AIProvider,
  type LiveProviderId,
  type ProviderId,
  type ProviderStatusDTO,
} from '../services/ai';
import {
  SUPPORTED_SPEECH_LANGUAGES,
  type VoiceOption,
} from '../services/voice';
import {
  PLAYBACK_SPEED_OPTIONS,
  type AnswerDisplayMode,
  type PlaybackSpeed,
  type ReadingScale,
  type ThemeMode,
  type UserPreferences,
} from '../types/audio';
import type {
  DesktopSettings,
  DesktopSettingsUpdateResult,
  DesktopStatusSnapshot,
  UpdateStatusSnapshot,
} from '../types/desktop';
import { DesktopSettingsSection } from './DesktopSettingsSection';

interface SettingsModalProps {
  open: boolean;
  preferences: UserPreferences;
  availableVoices: readonly VoiceOption[];
  speechSupported: boolean;
  voiceInputSupported: boolean;
  providerStatuses: Record<LiveProviderId, ProviderStatusDTO>;
  onProviderStatusChange: (providerId: LiveProviderId, status: ProviderStatusDTO) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onResetSamples: () => void;
  onClose: () => void;
  desktopState?: DesktopStatusSnapshot | null;
  onUpdateDesktopSettings?: (
    patch: Partial<DesktopSettings>
  ) => Promise<DesktopSettingsUpdateResult | null>;
  onQuitDesktopApp?: () => void;
  updateStatus?: UpdateStatusSnapshot | null;
  onCheckForUpdates?: () => void;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  onDismissUpdate?: () => void;
}

interface ProviderCredentialCardProps {
  provider: AIProvider;
  providerId: LiveProviderId;
  status: ProviderStatusDTO;
  modalOpen: boolean;
  onStatusChange: (providerId: LiveProviderId, status: ProviderStatusDTO) => void;
}

function getKeyPlaceholderPrefix(providerId: LiveProviderId): string {
  if (providerId === 'anthropic') {
    return 'sk-ant-…';
  }
  if (providerId === 'xai') {
    return 'xai-…';
  }
  if (providerId === 'google') {
    return 'AIza…';
  }
  return 'sk-…';
}

function ProviderCredentialCard({
  provider,
  providerId,
  status,
  modalOpen,
  onStatusChange,
}: ProviderCredentialCardProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!modalOpen) {
      // Never retain typed credentials in component state when Settings closes.
      setApiKeyInput('');
      setFeedback(null);
      setBusy(false);
    }
  }, [modalOpen]);

  async function handleSaveKey(event: FormEvent) {
    event.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setFeedback({
        kind: 'error',
        message: `Paste your ${provider.vendor} API key before validating.`,
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const updated = await saveAndValidateProviderKey(providerId, trimmed);
      setApiKeyInput('');
      onStatusChange(providerId, updated);
      setFeedback({
        kind: 'success',
        message: `Validated and active (${updated.maskedHint ?? 'configured'}).`,
      });
    } catch (error) {
      const message =
        error instanceof ProviderClientError
          ? error.message
          : `Unable to validate this ${provider.vendor} key right now. Please retry.`;
      setFeedback({ kind: 'error', message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveKey() {
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await removeProviderKey(providerId);
      setApiKeyInput('');
      onStatusChange(providerId, updated);
      setFeedback({
        kind: 'success',
        message: updated.configured
          ? 'Session override cleared. Server environment key remains active.'
          : `${provider.vendor} API key removed from server session memory.`,
      });
    } catch (error) {
      const message =
        error instanceof ProviderClientError
          ? error.message
          : `Could not remove the ${provider.vendor} key right now.`;
      setFeedback({ kind: 'error', message });
    } finally {
      setBusy(false);
    }
  }

  async function handleModelChange(nextModel: string) {
    if (!nextModel || nextModel === status.model) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await updateProviderModel(providerId, nextModel);
      onStatusChange(providerId, updated);
      setFeedback({
        kind: 'success',
        message: `Default model updated to ${updated.model}.`,
      });
    } catch (error) {
      const message =
        error instanceof ProviderClientError
          ? error.message
          : `Could not update the ${provider.vendor} model right now.`;
      setFeedback({ kind: 'error', message });
    } finally {
      setBusy(false);
    }
  }

  const inputId = `${providerId}-api-key-input`;
  const modelSelectId = `${providerId}-model-select`;
  const modelOptions =
    status.availableModels && status.availableModels.length > 0
      ? status.availableModels
      : [status.model];

  return (
    <div
      data-testid={`provider-card-${providerId}`}
      className="rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <KeyRound size={14} strokeWidth={1.6} className="text-[var(--audio-accent)] shrink-0" />
          <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">
            {provider.vendor}
            <span className="mx-1.5 text-[var(--audio-ink-muted)]" aria-hidden="true">
              ·
            </span>
            <span>{provider.name}</span>
          </p>
        </div>
        <span
          data-testid={`${providerId}-status-label`}
          className={`text-[12px] whitespace-nowrap ${
            status.configured
              ? 'text-[var(--audio-accent)] font-medium'
              : 'text-[var(--audio-ink-muted)]'
          }`}
        >
          {status.configured
            ? `Configured · ${status.maskedHint ?? '••••'}`
            : 'Not configured'}
        </span>
      </div>

      <p className="text-[12px] text-[var(--audio-ink-muted)] leading-relaxed">
        {provider.description}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--audio-ink-muted)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <label htmlFor={modelSelectId} className="shrink-0">
            Model:
          </label>
          {modelOptions.length > 1 ? (
            <select
              id={modelSelectId}
              data-testid={`${providerId}-model-select`}
              value={status.model}
              disabled={busy}
              onChange={(event) => void handleModelChange(event.target.value)}
              className="audio-mono text-[11.5px] text-[var(--audio-ink)] bg-[var(--audio-surface)] border border-[var(--audio-border)] rounded px-2 py-0.5 focus:border-[var(--audio-border-strong)] focus:outline-none disabled:opacity-50"
            >
              {modelOptions.map((modelOption) => (
                <option key={modelOption} value={modelOption}>
                  {modelOption}
                </option>
              ))}
            </select>
          ) : (
            <span className="audio-mono text-[var(--audio-ink)]">{status.model}</span>
          )}
          {status.configured && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Source: {status.source === 'env' ? 'Server environment' : 'Server session memory'}
              </span>
            </>
          )}
        </div>
        {status.configured && status.source === 'runtime' && (
          <button
            type="button"
            disabled={busy}
            data-testid={`${providerId}-remove-key`}
            onClick={handleRemoveKey}
            className="inline-flex items-center gap-1 text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] audio-panel-transition disabled:opacity-50"
          >
            <Trash2 size={12} strokeWidth={1.6} />
            <span>Remove key</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSaveKey} className="flex flex-col sm:flex-row gap-2">
        <label htmlFor={inputId} className="sr-only">
          {provider.vendor} API key
        </label>
        <input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={apiKeyInput}
          onChange={(event) => setApiKeyInput(event.target.value)}
          placeholder={
            status.configured
              ? `Enter a new ${provider.vendor} key to update…`
              : `Enter ${provider.vendor} API key (${getKeyPlaceholderPrefix(providerId)})`
          }
          className="flex-1 min-w-0 px-3 py-2 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface)] focus:border-[var(--audio-border-strong)] focus:outline-none text-[13px] text-[var(--audio-ink)] placeholder:text-[var(--audio-ink-muted)]"
        />
        <button
          type="submit"
          disabled={busy || !apiKeyInput.trim()}
          data-testid={`${providerId}-save-key`}
          className="px-4 py-2 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] text-[12.5px] font-medium hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed audio-panel-transition whitespace-nowrap shrink-0"
        >
          {busy ? 'Validating…' : 'Validate & save'}
        </button>
      </form>

      {feedback && (
        <div
          role="status"
          data-testid={`${providerId}-key-feedback`}
          className={`flex items-start gap-2 text-[12px] leading-relaxed ${
            feedback.kind === 'success'
              ? 'text-[var(--audio-accent)]'
              : 'text-[var(--audio-ink)]'
          }`}
        >
          {feedback.kind === 'success' && (
            <Check size={14} strokeWidth={1.8} className="shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  );
}

export function SettingsModal({
  open,
  preferences,
  availableVoices,
  speechSupported,
  voiceInputSupported,
  providerStatuses,
  onProviderStatusChange,
  onUpdatePreferences,
  onResetSamples,
  onClose,
  desktopState = null,
  onUpdateDesktopSettings,
  onQuitDesktopApp,
  updateStatus = null,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onDismissUpdate,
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

  const configurableProviders = AI_PROVIDERS.filter(
    (provider) => provider.apiStatus === 'configurable'
  );
  const readOnlyProviders = AI_PROVIDERS.filter(
    (provider) => provider.apiStatus !== 'configurable'
  );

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

            <div className="space-y-3">
              {configurableProviders.map((provider) => {
                const liveId = provider.id as LiveProviderId;
                return (
                  <ProviderCredentialCard
                    key={provider.id}
                    provider={provider}
                    providerId={liveId}
                    status={providerStatuses[liveId]}
                    modalOpen={open}
                    onStatusChange={onProviderStatusChange}
                  />
                );
              })}
            </div>

            <p className="text-[11.5px] text-[var(--audio-ink-muted)] leading-relaxed">
              Each provider key is isolated in server memory and validated through the backend. Keys are never stored in browser storage, logged, or returned in full.
            </p>

            {readOnlyProviders.length > 0 && (
              <div className="divide-y divide-[var(--audio-border)]/70 border-t border-[var(--audio-border)]/70 pt-1">
                {readOnlyProviders.map((provider) => (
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
            )}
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
              Voice and speech
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p id="audio-auto-speech-label" className="text-[13.5px] font-medium text-[var(--audio-ink)]">
                  Automatic reading
                </p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  {speechSupported
                    ? 'Read new responses aloud automatically when they arrive.'
                    : 'Speech playback is not available in this browser.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="settings-auto-speech"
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
                <p className="text-[13.5px] font-medium text-[var(--audio-ink)]">
                  Default reading mode
                </p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Choose summary or complete original response.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)] shrink-0 self-start sm:self-auto">
                {(
                  [
                    { id: 'summary', label: 'Summary' },
                    { id: 'full', label: 'Full response' },
                  ] as { id: AnswerDisplayMode; label: string }[]
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`settings-speech-mode-${option.id}`}
                    aria-pressed={preferences.speechReadingMode === option.id}
                    onClick={() => onUpdatePreferences({ speechReadingMode: option.id })}
                    className={`px-3 py-1.5 rounded text-[12px] font-medium whitespace-nowrap audio-panel-transition ${
                      preferences.speechReadingMode === option.id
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
                <label
                  htmlFor="audio-settings-voice"
                  className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
                >
                  Preferred voice
                </label>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  {availableVoices.length > 0
                    ? `${availableVoices.length} browser ${availableVoices.length === 1 ? 'voice' : 'voices'} available locally.`
                    : 'Using system default voice.'}
                </p>
              </div>
              <select
                id="audio-settings-voice"
                data-testid="settings-voice-select"
                value={preferences.voiceURI}
                onChange={(event) => onUpdatePreferences({ voiceURI: event.target.value })}
                className="text-[12.5px] text-[var(--audio-ink)] bg-[var(--audio-surface-elevated)] border border-[var(--audio-border)] rounded-md px-3 py-1.5 focus:border-[var(--audio-border-strong)] focus:outline-none max-w-full sm:max-w-[230px] self-start sm:self-auto"
              >
                <option value="">System default</option>
                {availableVoices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="audio-settings-language"
                  className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
                >
                  Voice language
                </label>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Applied to speech recognition and default voice matching.
                </p>
              </div>
              <select
                id="audio-settings-language"
                data-testid="settings-language-select"
                value={preferences.voiceLanguage}
                onChange={(event) => onUpdatePreferences({ voiceLanguage: event.target.value })}
                className="text-[12.5px] text-[var(--audio-ink)] bg-[var(--audio-surface-elevated)] border border-[var(--audio-border)] rounded-md px-3 py-1.5 focus:border-[var(--audio-border-strong)] focus:outline-none self-start sm:self-auto"
              >
                {SUPPORTED_SPEECH_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="audio-settings-speed"
                  className="text-[13.5px] font-medium text-[var(--audio-ink)] block"
                >
                  Speech speed
                </label>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  Applied immediately to active and upcoming playback.
                </p>
              </div>
              <select
                id="audio-settings-speed"
                data-testid="settings-speed-select"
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

            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <p id="audio-auto-submit-voice-label" className="text-[13.5px] font-medium text-[var(--audio-ink)]">
                  Auto-submit voice input
                </p>
                <p className="text-[12px] text-[var(--audio-ink-muted)]">
                  {voiceInputSupported
                    ? 'Off by default so you can review and edit transcribed text first.'
                    : 'Browser speech recognition is unavailable here; typing stays active.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="settings-auto-submit-voice"
                aria-checked={preferences.autoSubmitVoice}
                aria-labelledby="audio-auto-submit-voice-label"
                onClick={() =>
                  onUpdatePreferences({ autoSubmitVoice: !preferences.autoSubmitVoice })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border audio-panel-transition ${
                  preferences.autoSubmitVoice
                    ? 'bg-[var(--audio-ink)] border-[var(--audio-ink)]'
                    : 'bg-[var(--audio-surface-subtle)] border-[var(--audio-border-strong)]/70'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                    preferences.autoSubmitVoice
                      ? 'translate-x-[22px] bg-[var(--audio-surface)]'
                      : 'translate-x-[3px] bg-[var(--audio-ink-muted)]'
                  }`}
                />
              </button>
            </div>
          </section>

          {desktopState && onUpdateDesktopSettings && onQuitDesktopApp && (
            <DesktopSettingsSection
              desktopState={desktopState}
              modalOpen={open}
              onUpdateDesktopSettings={onUpdateDesktopSettings}
              onQuitDesktopApp={onQuitDesktopApp}
              updateStatus={updateStatus}
              onCheckForUpdates={onCheckForUpdates}
              onDownloadUpdate={onDownloadUpdate}
              onInstallUpdate={onInstallUpdate}
              onDismissUpdate={onDismissUpdate}
            />
          )}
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
