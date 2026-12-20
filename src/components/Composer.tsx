import { useEffect, useRef, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Check, FileText, Mic, Paperclip, Square, X } from 'lucide-react';
import { ProviderSelector } from './ProviderSelector';
import { formatFileSize } from '../lib/attachmentUtils';
import type { LiveProviderId, ProviderId, ProviderStatusDTO } from '../services/ai';
import type { VoiceInputState } from '../services/voice';
import type { AttachmentMeta } from '../types/audio';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  providerId: ProviderId;
  onProviderChange: (providerId: ProviderId) => void;
  attachments: readonly AttachmentMeta[];
  onFilesSelected: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  voiceInputState?: VoiceInputState;
  onToggleVoiceInput?: () => void;
  onStopVoiceInput?: () => void;
  onCancelVoiceInput?: () => void;
  onDismissVoiceError?: () => void;
  onMicrophoneClick?: () => void;
  onEmptySubmitAttempt?: () => void;
  disabled?: boolean;
  placeholder?: string;
  showProviderSelector?: boolean;
  providerStatuses?: Partial<Record<LiveProviderId, ProviderStatusDTO>>;
  providerClassName?: string;
  providerDirection?: 'up' | 'down';
  autoFocus?: boolean;
  focusSignal?: number;
  compact?: boolean;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  providerId,
  onProviderChange,
  attachments,
  onFilesSelected,
  onRemoveAttachment,
  voiceInputState,
  onToggleVoiceInput,
  onStopVoiceInput,
  onCancelVoiceInput,
  onDismissVoiceError,
  onMicrophoneClick,
  onEmptySubmitAttempt,
  disabled = false,
  placeholder = 'Ask anything with quiet focus…',
  showProviderSelector = true,
  providerStatuses,
  providerClassName = '',
  providerDirection = 'up',
  autoFocus = false,
  focusSignal = 0,
  compact = false,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const voiceStatus = voiceInputState?.status ?? 'idle';
  const isRequestingMic = voiceStatus === 'requesting-permission';
  const isListening = voiceStatus === 'listening';
  const isProcessingVoice = voiceStatus === 'processing';
  const isVoiceActive = isRequestingMic || isListening || isProcessingVoice;
  const isVoiceSuccess = voiceStatus === 'success';
  const isVoiceError = voiceStatus === 'error' && Boolean(voiceInputState?.errorMessage);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    const maxHeight = compact ? 104 : 148;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [value, compact]);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (focusSignal > 0 && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    if (isVoiceSuccess && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isVoiceSuccess]);

  function triggerSubmit() {
    if (disabled) {
      return;
    }
    if (isListening || isRequestingMic) {
      onStopVoiceInput?.();
      return;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      textareaRef.current?.focus();
      onEmptySubmitAttempt?.();
      return;
    }
    onSubmit(trimmed);
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    triggerSubmit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      triggerSubmit();
    }
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      onFilesSelected(event.target.files);
    }
    // Reset input so re-selecting the same file after removal triggers onChange.
    event.target.value = '';
  }

  function handleMicButtonClick() {
    if (onToggleVoiceInput) {
      onToggleVoiceInput();
      return;
    }
    onMicrophoneClick?.();
  }

  const hasText = value.trim().length > 0;
  const micLabel = isListening
    ? 'Stop voice recording'
    : isRequestingMic
      ? 'Waiting for microphone permission'
      : isProcessingVoice
        ? 'Processing speech'
        : 'Start voice input';

  return (
    <form
      onSubmit={handleFormSubmit}
      className={`rounded-lg border ${
        isListening
          ? 'border-[var(--audio-accent)]'
          : 'border-[var(--audio-border)] focus-within:border-[var(--audio-border-strong)]'
      } bg-[var(--audio-surface-elevated)] audio-panel-transition ${
        compact ? 'px-3.5 pt-2.5 pb-2' : 'px-4 pt-3 pb-2.5'
      }`}
    >
      <input
        ref={fileInputRef}
        data-testid={compact ? 'compact-file-input' : 'expanded-file-input'}
        type="file"
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        multiple
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Choose PDF or text file to attach"
      />

      {attachments.length > 0 && (
        <ul
          aria-label="Selected attachments"
          className="mb-2 pb-2 border-b border-[var(--audio-border)]/55 space-y-1"
        >
          {attachments.map((file) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-2 text-[12px] text-[var(--audio-ink-secondary)]"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <FileText
                  size={13}
                  strokeWidth={1.6}
                  aria-hidden="true"
                  className="text-[var(--audio-accent)] shrink-0"
                />
                <span className="truncate font-medium text-[var(--audio-ink)]">{file.name}</span>
                <span className="text-[var(--audio-ink-muted)] shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="audio-mono text-[11px] text-[var(--audio-ink-muted)] shrink-0">
                  {formatFileSize(file.sizeBytes)}
                </span>
                <span className="hidden sm:inline text-[11px] text-[var(--audio-ink-muted)] shrink-0">
                  · Preview only
                </span>
              </span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(file.id)}
                aria-label={`Remove attachment ${file.name}`}
                className="p-0.5 rounded text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] shrink-0 audio-panel-transition"
              >
                <X size={13} strokeWidth={1.6} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {(isVoiceActive || isVoiceSuccess || isVoiceError) && (
        <div
          data-testid="voice-input-status"
          role={isVoiceError ? 'alert' : 'status'}
          aria-live="polite"
          className="mb-2 pb-2 border-b border-[var(--audio-border)]/60 flex flex-wrap items-center justify-between gap-2 text-[12px]"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {isListening && (
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-[var(--audio-accent)] shrink-0"
              />
            )}
            {isVoiceSuccess && (
              <Check
                size={13}
                strokeWidth={1.8}
                aria-hidden="true"
                className="text-[var(--audio-accent)] shrink-0"
              />
            )}
            <span
              className={`min-w-0 leading-snug ${
                isVoiceError
                  ? 'text-[var(--audio-ink)]'
                  : isListening || isVoiceSuccess
                    ? 'text-[var(--audio-accent)] font-medium'
                    : 'text-[var(--audio-ink-secondary)]'
              }`}
            >
              {isRequestingMic && 'Requesting microphone access…'}
              {isListening && 'Listening… speak now, then stop to review.'}
              {isProcessingVoice && 'Processing transcript…'}
              {isVoiceSuccess && 'Transcript ready — review or edit before sending.'}
              {isVoiceError && voiceInputState?.errorMessage}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isListening && onStopVoiceInput && (
              <button
                type="button"
                data-testid="voice-stop-button"
                onClick={onStopVoiceInput}
                className="px-2 py-0.5 rounded border border-[var(--audio-border-strong)] bg-[var(--audio-surface)] hover:border-[var(--audio-ink)] text-[11.5px] font-medium text-[var(--audio-ink)] audio-panel-transition"
              >
                Done
              </button>
            )}
            {isVoiceActive && onCancelVoiceInput && (
              <button
                type="button"
                data-testid="voice-cancel-button"
                onClick={onCancelVoiceInput}
                className="px-2 py-0.5 rounded text-[11.5px] text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition"
              >
                Cancel
              </button>
            )}
            {isVoiceError && onDismissVoiceError && (
              <button
                type="button"
                onClick={onDismissVoiceError}
                aria-label="Dismiss voice notice"
                className="p-0.5 rounded text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] audio-panel-transition"
              >
                <X size={13} strokeWidth={1.6} />
              </button>
            )}
          </div>
        </div>
      )}

      <label htmlFor={compact ? 'audio-compact-input' : 'audio-expanded-input'} className="sr-only">
        Ask AUDIO
      </label>
      <textarea
        ref={textareaRef}
        id={compact ? 'audio-compact-input' : 'audio-expanded-input'}
        rows={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={isListening ? 'Listening for your question…' : placeholder}
        className={`w-full resize-none bg-transparent text-[var(--audio-ink)] placeholder:text-[var(--audio-ink-muted)]/80 focus:outline-none leading-relaxed ${
          compact ? 'text-[14.5px] min-h-[28px]' : 'text-[14.5px] min-h-[34px]'
        }`}
      />

      <div
        className={`flex items-center justify-between gap-2 border-t border-[var(--audio-border)]/60 ${
          compact ? 'pt-2 mt-1.5' : 'pt-2.5 mt-1'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {showProviderSelector && (
            <div className={providerClassName}>
              <ProviderSelector
                value={providerId}
                onChange={onProviderChange}
                providerStatuses={providerStatuses}
                direction={providerDirection}
                align="left"
              />
            </div>
          )}
          <span className="hidden sm:inline text-[11px] text-[var(--audio-ink-muted)] pl-1 whitespace-nowrap">
            Enter to send · Shift+Enter newline
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach PDF or text file"
            title="Attach PDF or text file"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <Paperclip size={15} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            data-testid={compact ? 'compact-mic-button' : 'expanded-mic-button'}
            onClick={handleMicButtonClick}
            disabled={disabled || isProcessingVoice}
            aria-label={micLabel}
            aria-pressed={isListening || isRequestingMic}
            title={micLabel}
            className={`w-8 h-8 rounded-md flex items-center justify-center audio-panel-transition disabled:opacity-45 disabled:cursor-not-allowed ${
              isListening || isRequestingMic
                ? 'border border-[var(--audio-accent)] bg-[var(--audio-surface-subtle)] text-[var(--audio-accent)]'
                : 'text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)]'
            }`}
          >
            {isListening ? (
              <Square size={12} strokeWidth={1.8} fill="currentColor" />
            ) : (
              <Mic size={15} strokeWidth={1.6} />
            )}
          </button>

          <button
            type="submit"
            disabled={!hasText || disabled || isVoiceActive}
            aria-label="Submit prompt"
            className={`ml-1 w-8 h-8 rounded-md flex items-center justify-center audio-panel-transition ${
              hasText && !disabled && !isVoiceActive
                ? 'bg-[var(--audio-ink)] text-[var(--audio-surface)] hover:opacity-85'
                : 'bg-[var(--audio-surface-subtle)] text-[var(--audio-ink-muted)] cursor-not-allowed'
            }`}
          >
            <ArrowUp size={15} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </form>
  );
}
