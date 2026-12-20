import type { StructuredSummary } from '../services/summarization';
import type { ReadingScale } from '../types/audio';

interface StructuredSummaryViewProps {
  summary: StructuredSummary;
  readingScale: ReadingScale;
}

export function StructuredSummaryView({
  summary,
  readingScale,
}: StructuredSummaryViewProps) {
  const headingSize =
    readingScale === 'comfortable'
      ? 'text-[29px] sm:text-[33px] leading-[1.22]'
      : 'text-[25px] sm:text-[29px] leading-[1.24]';
  const bodySize =
    readingScale === 'comfortable'
      ? 'text-[16px] leading-[1.82]'
      : 'text-[14.5px] leading-[1.76]';
  const compactBodySize =
    readingScale === 'comfortable'
      ? 'text-[15px] leading-[1.74]'
      : 'text-[14px] leading-[1.68]';

  return (
    <div data-testid="structured-summary" data-summary-mode={summary.mode} className="space-y-6">
      <div className="space-y-3.5">
        <h2
          className={`audio-serif font-medium text-[var(--audio-ink)] tracking-[-0.01em] ${headingSize}`}
          style={{ textWrap: 'balance' }}
        >
          {summary.title}
        </h2>

        <p className={`text-[var(--audio-ink-secondary)] ${bodySize}`}>
          {summary.overview}
        </p>
      </div>

      {summary.importantPoints.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-[var(--audio-ink-muted)]">
            {summary.mode === 'takeaways' ? 'Key takeaways' : 'Important points'}
          </h3>
          <ul className="space-y-2">
            {summary.importantPoints.map((point, idx) => (
              <li
                key={`point-${idx}`}
                className={`flex items-start gap-2.5 text-[var(--audio-ink-secondary)] ${compactBodySize}`}
              >
                <span
                  aria-hidden="true"
                  className="mt-[0.68em] w-1 h-1 rounded-full bg-[var(--audio-accent)] shrink-0"
                />
                <span className="min-w-0 break-words">{point}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.steps && summary.steps.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-[var(--audio-ink-muted)]">
            Step-by-step
          </h3>
          <ol className="space-y-2.5">
            {summary.steps.map((step, idx) => (
              <li
                key={`step-${idx}`}
                className={`flex items-start gap-3 text-[var(--audio-ink-secondary)] ${compactBodySize}`}
              >
                <span className="audio-mono text-[11.5px] text-[var(--audio-accent)] mt-[0.28em] shrink-0 w-4 text-right">
                  {idx + 1}.
                </span>
                <span className="min-w-0 break-words">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {summary.examples && summary.examples.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-[11.5px] font-medium tracking-[0.02em] text-[var(--audio-ink-muted)]">
            Practical examples
          </h3>
          <div className="space-y-3">
            {summary.examples.map((example, idx) => (
              <div
                key={`example-${idx}`}
                className="border-l-2 border-[var(--audio-border-strong)]/70 pl-4 py-0.5 space-y-1"
              >
                <p className="text-[12px] font-medium text-[var(--audio-ink)]">
                  {example.label}
                </p>
                <p
                  className={`text-[var(--audio-ink-secondary)] whitespace-pre-wrap break-words ${compactBodySize}`}
                >
                  {example.content}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {summary.takeaway && (
        <section className="pt-3.5 border-t border-[var(--audio-border)]/55 space-y-1">
          <p className="text-[11.5px] font-medium text-[var(--audio-ink-muted)]">
            Final takeaway
          </p>
          <p className={`text-[var(--audio-ink)] font-medium ${compactBodySize}`}>
            {summary.takeaway}
          </p>
        </section>
      )}

      {summary.uncertaintyNote && (
        <section className="border-l-2 border-[var(--audio-accent)]/60 pl-3.5 py-0.5 space-y-0.5">
          <p className="text-[11px] font-medium text-[var(--audio-ink-muted)]">
            Uncertainty & caveats (from original)
          </p>
          <p className="text-[12.5px] leading-[1.6] text-[var(--audio-ink-muted)]">
            {summary.uncertaintyNote}
          </p>
        </section>
      )}
    </div>
  );
}
