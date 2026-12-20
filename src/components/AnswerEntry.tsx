import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Pause,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { formatAnswerForClipboard, formatFileSize } from '../lib/attachmentUtils';
import {
  formatOriginalResponseForClipboard,
  formatStructuredSummaryForClipboard,
  getActiveSummary,
  getOriginalResponseText,
} from '../lib/summaryUtils';
import { getProviderById, isLiveProviderId, type ChatMessage } from '../services/ai';
import type { SummaryMode } from '../services/summarization';
import type { SpeechPlaybackState, SpeechReadingMode } from '../services/voice';
import type { ReadingScale } from '../types/audio';
import { StructuredSummaryView } from './StructuredSummaryView';
import { SummaryControlsBar } from './SummaryControlsBar';

interface AnswerEntryProps {
  message: ChatMessage;
  isExpanded: boolean;
  isSaved: boolean;
  isOriginalSaved?: boolean;
  summarizingMode?: SummaryMode | null;
  summaryError?: { mode: SummaryMode; message: string } | null;
  playbackState?: SpeechPlaybackState;
  onToggleSpeakMessage?: (message: ChatMessage, mode: SpeechReadingMode) => void;
  onStopSpeaking?: () => void;
  onToggleExpand: (messageId: string) => void;
  onToggleSave: (messageId: string) => void;
  onToggleSaveOriginal?: (messageId: string) => void;
  onRequestSummaryMode?: (messageId: string, mode: SummaryMode) => void;
  onRetry?: (messageId: string) => void;
  onOpenSettings?: () => void;
  readingScale: ReadingScale;
  isLast?: boolean;
}

async function writeTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function AnswerEntry({
  message,
  isExpanded,
  isSaved,
  isOriginalSaved = false,
  summarizingMode = null,
  summaryError = null,
  playbackState,
  onToggleSpeakMessage,
  onStopSpeaking,
  onToggleExpand,
  onToggleSave,
  onToggleSaveOriginal,
  onRequestSummaryMode,
  onRetry,
  onOpenSettings,
  readingScale,
  isLast = false,
}: AnswerEntryProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedOriginal, setCopiedOriginal] = useState(false);

  useEffect(() => {
    if (!copiedSummary) {
      return;
    }
    const timer = window.setTimeout(() => setCopiedSummary(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedSummary]);

  useEffect(() => {
    if (!copiedOriginal) {
      return;
    }
    const timer = window.setTimeout(() => setCopiedOriginal(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedOriginal]);

  const provider = getProviderById(message.providerId);
  const bodySize =
    readingScale === 'comfortable'
      ? 'text-[16px] leading-[1.84]'
      : 'text-[14.5px] leading-[1.78]';
  const headingSize =
    readingScale === 'comfortable'
      ? 'text-[29px] sm:text-[33px] leading-[1.22]'
      : 'text-[25px] sm:text-[29px] leading-[1.24]';

  if (message.role === 'user') {
    return (
      <article className="pt-9 first:pt-2 pb-6">
        <div className="flex items-center gap-2 text-[11.5px] text-[var(--audio-ink-muted)] mb-2">
          <span>Inquiry</span>
          <span aria-hidden="true">·</span>
          <span>
            {provider.vendor} {provider.name}
          </span>
        </div>
        <p
          className={`text-[var(--audio-ink)] font-medium max-w-[64ch] whitespace-pre-wrap ${
            readingScale === 'comfortable'
              ? 'text-[17px] leading-[1.65]'
              : 'text-[15.5px] leading-[1.62]'
          }`}
        >
          {message.text}
        </p>

        {message.attachments && message.attachments.length > 0 && (
          <ul
            aria-label="Attached files"
            className="mt-3 space-y-1 max-w-[64ch]"
          >
            {message.attachments.map((file) => (
              <li
                key={file.id}
                className="flex items-center gap-1.5 text-[12px] text-[var(--audio-ink-muted)]"
              >
                <FileText size={13} strokeWidth={1.6} aria-hidden="true" className="text-[var(--audio-accent)] shrink-0" />
                <span className="text-[var(--audio-ink-secondary)] font-medium truncate">
                  {file.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="audio-mono text-[11px]">{formatFileSize(file.sizeBytes)}</span>
                <span aria-hidden="true">·</span>
                <span>Not analyzed</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    );
  }

  if (message.status === 'loading') {
    const isLiveRequest = isLiveProviderId(message.providerId) && !message.isSample;
    return (
      <article
        data-testid="assistant-loading"
        aria-busy="true"
        aria-live="polite"
        className={isLast ? 'pb-6' : 'pb-10 border-b border-[var(--audio-border)]/75'}
      >
        <div className="max-w-[64ch] space-y-4">
          <div className="flex items-center gap-2 text-[11.5px] text-[var(--audio-ink-muted)]">
            <span className="font-medium text-[var(--audio-accent)]">
              {isLiveRequest ? 'Thinking' : 'Preparing'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isLiveRequest
                ? `Waiting for ${provider.vendor} response`
                : 'Demonstration response'}
            </span>
          </div>
          <div className="space-y-2.5 pt-1">
            <div className="h-6 w-3/4 rounded bg-[var(--audio-surface-subtle)] animate-pulse" />
            <div className="h-3.5 w-full rounded bg-[var(--audio-surface-subtle)]/85 animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-[var(--audio-surface-subtle)]/85 animate-pulse" />
          </div>
        </div>
      </article>
    );
  }

  if (message.status === 'error') {
    const needsKey =
      message.errorCode === 'MISSING_KEY' || message.errorCode === 'INVALID_KEY';
    return (
      <article
        data-testid="assistant-error"
        role="alert"
        className={isLast ? 'pb-6' : 'pb-10 border-b border-[var(--audio-border)]/75'}
      >
        <div className="max-w-[64ch] rounded-md border border-[var(--audio-border-strong)]/60 bg-[var(--audio-surface-subtle)] px-4 py-4 space-y-3">
          <div className="flex items-center gap-2 text-[11.5px] text-[var(--audio-ink-muted)]">
            <span className="font-medium text-[var(--audio-ink)]">Unable to complete request</span>
            <span aria-hidden="true">·</span>
            <span>{provider.vendor}</span>
          </div>
          <p className="text-[13.5px] text-[var(--audio-ink-secondary)] leading-relaxed">
            {message.errorMessage ?? 'Something interrupted preparing the response. Please retry.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {onRetry && (
              <button
                type="button"
                onClick={() => onRetry(message.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--audio-border-strong)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[12px] font-medium text-[var(--audio-ink)] audio-panel-transition"
              >
                <RotateCcw size={13} strokeWidth={1.6} />
                <span>Retry</span>
              </button>
            )}
            {needsKey && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--audio-ink)] text-[var(--audio-surface)] hover:opacity-85 text-[12px] font-medium audio-panel-transition"
              >
                <span>Open Settings</span>
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  const response = message.response;
  if (!response) {
    return null;
  }

  const isLive = isLiveProviderId(response.origin);
  const liveVendorLabel = isLiveProviderId(response.origin)
    ? getProviderById(response.origin).vendor
    : '';
  const responseOriginTag = isLiveProviderId(response.origin) ? response.origin : 'sample';
  const activeSummary = getActiveSummary(response);
  const originalText = getOriginalResponseText(response);
  const originalWordCount = originalText
    ? originalText.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const isSpeakingThis =
    playbackState?.messageId === message.id && playbackState.status === 'speaking';
  const isPausedThis =
    playbackState?.messageId === message.id && playbackState.status === 'paused';
  const isSummarySpeaking = isSpeakingThis && playbackState?.readingMode === 'summary';
  const isSummaryPaused = isPausedThis && playbackState?.readingMode === 'summary';
  const isFullSpeaking = isSpeakingThis && playbackState?.readingMode === 'full';
  const isFullPaused = isPausedThis && playbackState?.readingMode === 'full';
  const speechSupported = playbackState?.isSupported ?? false;

  async function handleCopySummary() {
    const text = activeSummary
      ? formatStructuredSummaryForClipboard(activeSummary, responseOriginTag)
      : formatAnswerForClipboard(message);
    const ok = await writeTextToClipboard(text);
    if (ok) {
      setCopiedSummary(true);
    }
  }

  async function handleCopyOriginal() {
    const ok = await writeTextToClipboard(formatOriginalResponseForClipboard(message));
    if (ok) {
      setCopiedOriginal(true);
    }
  }

  return (
    <article
      data-testid="assistant-answer"
      data-response-origin={responseOriginTag}
      className={isLast ? 'pb-6' : 'pb-10 border-b border-[var(--audio-border)]/75'}
    >
      <div className="max-w-[64ch]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--audio-ink-muted)] mb-3.5">
          {isLive ? (
            <>
              <span className="font-medium text-[var(--audio-accent)]">Live response</span>
              <span aria-hidden="true">·</span>
              <span>{liveVendorLabel}</span>
              {response.model && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="audio-mono text-[11px]">{response.model}</span>
                </>
              )}
              {activeSummary && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeSummary.engine === 'local'
                      ? 'Extractive summary'
                      : 'Structured summary'}
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span className="font-medium text-[var(--audio-ink-secondary)]">Summary</span>
              <span aria-hidden="true">·</span>
              <span>{activeSummary ? activeSummary.note : response.note}</span>
            </>
          )}
          {(isSpeakingThis || isPausedThis) && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="answer-speaking-indicator"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--audio-accent)]"
              >
                {isSpeakingThis && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--audio-accent)]"
                  />
                )}
                <span>
                  {isSpeakingThis
                    ? `Speaking ${playbackState?.readingMode === 'full' ? 'full' : 'summary'}`
                    : 'Paused'}
                </span>
              </span>
            </>
          )}
        </div>

        {onRequestSummaryMode && (
          <SummaryControlsBar
            activeMode={activeSummary?.mode ?? null}
            cachedSummaries={response.summaries}
            loadingMode={summarizingMode}
            onSelectMode={(mode) => onRequestSummaryMode(message.id, mode)}
          />
        )}

        {summarizingMode ? (
          <div
            data-testid="summary-loading"
            aria-busy="true"
            aria-live="polite"
            className="space-y-3 py-2"
          >
            <p className="text-[12px] text-[var(--audio-ink-muted)]">
              Structuring summary from the preserved original response…
            </p>
            <div className="h-6 w-3/4 rounded bg-[var(--audio-surface-subtle)] animate-pulse" />
            <div className="h-3.5 w-full rounded bg-[var(--audio-surface-subtle)]/85 animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-[var(--audio-surface-subtle)]/85 animate-pulse" />
          </div>
        ) : summaryError ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--audio-border-strong)]/60 bg-[var(--audio-surface-subtle)] px-4 py-3.5 space-y-2.5 mb-2"
          >
            <p className="text-[12.5px] font-medium text-[var(--audio-ink)]">
              Could not update summary
            </p>
            <p className="text-[13px] text-[var(--audio-ink-secondary)] leading-relaxed">
              {summaryError.message} Your original complete response remains intact below.
            </p>
            {onRequestSummaryMode && (
              <button
                type="button"
                onClick={() => onRequestSummaryMode(message.id, summaryError.mode)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--audio-border-strong)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[12px] font-medium text-[var(--audio-ink)] audio-panel-transition"
              >
                <RotateCcw size={12} strokeWidth={1.6} />
                <span>Retry summary</span>
              </button>
            )}
          </div>
        ) : activeSummary ? (
          <StructuredSummaryView summary={activeSummary} readingScale={readingScale} />
        ) : (
          <>
            <h2
              className={`audio-serif font-medium text-[var(--audio-ink)] tracking-[-0.01em] mb-4 ${headingSize}`}
              style={{ textWrap: 'balance' }}
            >
              {response.headline}
            </h2>
            <p className={`text-[var(--audio-ink-secondary)] ${bodySize}`}>
              {response.summary}
            </p>
          </>
        )}

        <div className="mt-6 pt-5 border-t border-[var(--audio-border)]/65 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleExpand(message.id)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-accent)] text-[12.5px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
          >
            <span>
              {isExpanded
                ? 'Collapse original response'
                : 'Read original response'}
            </span>
            {isExpanded ? (
              <ChevronUp size={14} strokeWidth={1.6} className="text-[var(--audio-accent)]" />
            ) : (
              <ChevronDown size={14} strokeWidth={1.6} className="text-[var(--audio-ink-muted)]" />
            )}
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleSpeakMessage && (
              <button
                type="button"
                data-testid="answer-listen-summary"
                disabled={!speechSupported}
                onClick={() => onToggleSpeakMessage(message, 'summary')}
                aria-pressed={isSummarySpeaking || isSummaryPaused}
                aria-label={
                  isSummarySpeaking
                    ? 'Pause reading summary'
                    : isSummaryPaused
                      ? 'Resume reading summary'
                      : 'Listen to summary'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] audio-panel-transition whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSummarySpeaking || isSummaryPaused
                    ? 'text-[var(--audio-accent)] bg-[var(--audio-surface-subtle)] font-medium'
                    : 'text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)]'
                }`}
              >
                {isSummarySpeaking ? (
                  <Pause size={13} strokeWidth={1.7} />
                ) : (
                  <Volume2 size={13} strokeWidth={1.6} />
                )}
                <span>
                  {isSummarySpeaking ? 'Pause' : isSummaryPaused ? 'Resume' : 'Listen'}
                </span>
              </button>
            )}

            {(isSpeakingThis || isPausedThis) && onStopSpeaking && (
              <button
                type="button"
                data-testid="answer-stop-speaking"
                onClick={onStopSpeaking}
                aria-label="Stop reading aloud"
                title="Stop"
                className="p-1.5 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition shrink-0"
              >
                <Square size={11.5} strokeWidth={1.7} />
              </button>
            )}

            <button
              type="button"
              onClick={handleCopySummary}
              aria-label={copiedSummary ? 'Summary copied' : 'Copy summary'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition whitespace-nowrap shrink-0"
            >
              {copiedSummary ? (
                <Check size={13} strokeWidth={1.8} className="text-[var(--audio-accent)]" />
              ) : (
                <Copy size={13} strokeWidth={1.6} />
              )}
              <span>{copiedSummary ? 'Copied' : 'Copy summary'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(message.id)}
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Remove saved summary' : 'Save summary'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] audio-panel-transition whitespace-nowrap shrink-0 ${
                isSaved
                  ? 'text-[var(--audio-accent)] bg-[var(--audio-surface-subtle)] font-medium'
                  : 'text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)]'
              }`}
            >
              <Bookmark
                size={13}
                strokeWidth={1.6}
                fill={isSaved ? 'currentColor' : 'none'}
              />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>

        {isExpanded && (
          <div
            data-testid="original-response-panel"
            className="mt-7 pt-5 border-t border-[var(--audio-border)]/55 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--audio-ink-muted)]">
                <span className="font-medium text-[var(--audio-ink-secondary)]">
                  Original complete response
                </span>
                {originalWordCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="audio-mono text-[11px]">{originalWordCount} words</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onToggleSpeakMessage && (
                  <button
                    type="button"
                    data-testid="answer-listen-full"
                    disabled={!speechSupported}
                    onClick={() => onToggleSpeakMessage(message, 'full')}
                    aria-pressed={isFullSpeaking || isFullPaused}
                    aria-label={
                      isFullSpeaking
                        ? 'Pause reading original response'
                        : isFullPaused
                          ? 'Resume reading original response'
                          : 'Read original response aloud'
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] audio-panel-transition whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                      isFullSpeaking || isFullPaused
                        ? 'text-[var(--audio-accent)] bg-[var(--audio-surface-subtle)] font-medium'
                        : 'text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)]'
                    }`}
                  >
                    {isFullSpeaking ? (
                      <Pause size={12} strokeWidth={1.7} />
                    ) : (
                      <Volume2 size={12} strokeWidth={1.6} />
                    )}
                    <span>
                      {isFullSpeaking ? 'Pause' : isFullPaused ? 'Resume' : 'Read aloud'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyOriginal}
                  aria-label={copiedOriginal ? 'Original response copied' : 'Copy original response'}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition whitespace-nowrap shrink-0"
                >
                  {copiedOriginal ? (
                    <Check size={12} strokeWidth={1.8} className="text-[var(--audio-accent)]" />
                  ) : (
                    <Copy size={12} strokeWidth={1.6} />
                  )}
                  <span>{copiedOriginal ? 'Copied' : 'Copy original'}</span>
                </button>

                {onToggleSaveOriginal && (
                  <button
                    type="button"
                    onClick={() => onToggleSaveOriginal(message.id)}
                    aria-pressed={isOriginalSaved}
                    aria-label={
                      isOriginalSaved
                        ? 'Remove saved original response'
                        : 'Save original response'
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] audio-panel-transition whitespace-nowrap shrink-0 ${
                      isOriginalSaved
                        ? 'text-[var(--audio-accent)] bg-[var(--audio-surface-subtle)] font-medium'
                        : 'text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)]'
                    }`}
                  >
                    <Bookmark
                      size={12}
                      strokeWidth={1.6}
                      fill={isOriginalSaved ? 'currentColor' : 'none'}
                    />
                    <span>{isOriginalSaved ? 'Saved original' : 'Save original'}</span>
                  </button>
                )}
              </div>
            </div>

            {response.rawText ? (
              <div
                data-testid="original-response-raw"
                className={`text-[var(--audio-ink-secondary)] whitespace-pre-wrap break-words ${bodySize}`}
              >
                {response.rawText}
              </div>
            ) : (
              <div className="space-y-6">
                {response.fullSections.map((section, idx) => (
                  <section key={section.heading ?? `section-${idx}`} className="space-y-2">
                    {section.heading && (
                      <h3 className="audio-serif text-[22px] font-medium text-[var(--audio-ink)] leading-snug">
                        {section.heading}
                      </h3>
                    )}
                    <p className={`text-[var(--audio-ink-secondary)] whitespace-pre-wrap ${bodySize}`}>
                      {section.body}
                    </p>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
