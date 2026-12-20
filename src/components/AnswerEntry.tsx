import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  RotateCcw,
} from 'lucide-react';
import { formatAnswerForClipboard, formatFileSize } from '../lib/attachmentUtils';
import { getProviderById, type ChatMessage } from '../services/ai';
import type { ReadingScale } from '../types/audio';

interface AnswerEntryProps {
  message: ChatMessage;
  isExpanded: boolean;
  isSaved: boolean;
  onToggleExpand: (messageId: string) => void;
  onToggleSave: (messageId: string) => void;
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
  onToggleExpand,
  onToggleSave,
  onRetry,
  onOpenSettings,
  readingScale,
  isLast = false,
}: AnswerEntryProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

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
    const isLiveOpenAI = message.providerId === 'openai' && !message.isSample;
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
              {isLiveOpenAI ? 'Thinking' : 'Preparing'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isLiveOpenAI ? 'Waiting for OpenAI response' : 'Demonstration response'}</span>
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

  async function handleCopy() {
    const ok = await writeTextToClipboard(formatAnswerForClipboard(message));
    if (ok) {
      setCopied(true);
    }
  }

  const isLive = response.origin === 'openai';

  return (
    <article
      data-testid="assistant-answer"
      data-response-origin={isLive ? 'openai' : 'sample'}
      className={isLast ? 'pb-6' : 'pb-10 border-b border-[var(--audio-border)]/75'}
    >
      <div className="max-w-[64ch]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--audio-ink-muted)] mb-3.5">
          {isLive ? (
            <>
              <span className="font-medium text-[var(--audio-accent)]">Live response</span>
              <span aria-hidden="true">·</span>
              <span>OpenAI</span>
              {response.model && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="audio-mono text-[11px]">{response.model}</span>
                </>
              )}
            </>
          ) : (
            <>
              <span className="font-medium text-[var(--audio-ink-secondary)]">Summary</span>
              <span aria-hidden="true">·</span>
              <span>{response.note}</span>
            </>
          )}
        </div>

        <h2
          className={`audio-serif font-medium text-[var(--audio-ink)] tracking-[-0.01em] mb-4 ${headingSize}`}
          style={{ textWrap: 'balance' }}
        >
          {response.headline}
        </h2>

        <p className={`text-[var(--audio-ink-secondary)] ${bodySize}`}>
          {response.summary}
        </p>

        <div className="mt-6 pt-5 border-t border-[var(--audio-border)]/65 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleExpand(message.id)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-accent)] text-[12.5px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
          >
            <span>
              {isExpanded
                ? 'Collapse full response'
                : isLive
                  ? 'Read complete response'
                  : 'Read full response'}
            </span>
            {isExpanded ? (
              <ChevronUp size={14} strokeWidth={1.6} className="text-[var(--audio-accent)]" />
            ) : (
              <ChevronDown size={14} strokeWidth={1.6} className="text-[var(--audio-ink-muted)]" />
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {!isLive && (
              <span className="hidden sm:inline text-[11.5px] text-[var(--audio-ink-muted)] mr-1 whitespace-nowrap">
                {response.fullSections.length} sections
              </span>
            )}

            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Answer copied' : 'Copy answer'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition whitespace-nowrap shrink-0"
            >
              {copied ? (
                <Check size={13} strokeWidth={1.8} className="text-[var(--audio-accent)]" />
              ) : (
                <Copy size={13} strokeWidth={1.6} />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(message.id)}
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Remove saved answer' : 'Save answer'}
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
          <div className="mt-7 space-y-6 pt-1">
            {isLive && response.rawText ? (
              <div className="space-y-4">
                <p className="text-[11.5px] text-[var(--audio-ink-muted)]">
                  Original complete response
                </p>
                <div className={`text-[var(--audio-ink-secondary)] whitespace-pre-wrap ${bodySize}`}>
                  {response.rawText}
                </div>
              </div>
            ) : (
              response.fullSections.map((section, idx) => (
                <section key={section.heading ?? `section-${idx}`} className="space-y-2">
                  {section.heading && (
                    <h3 className="audio-serif text-[22px] font-medium text-[var(--audio-ink)] leading-snug">
                      {section.heading}
                    </h3>
                  )}
                  <p className={`text-[var(--audio-ink-secondary)] ${bodySize}`}>
                    {section.body}
                  </p>
                </section>
              ))
            )}
          </div>
        )}
      </div>
    </article>
  );
}
