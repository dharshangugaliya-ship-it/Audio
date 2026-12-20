interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={compact ? 16 : 18}
        height={compact ? 16 : 18}
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-[var(--audio-accent)]"
      >
        <line x1="2.5" y1="9" x2="2.5" y2="9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="5.75" y1="6" x2="5.75" y2="12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="9" y1="3" x2="9" y2="15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="12.25" y1="6.5" x2="12.25" y2="11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="15.5" y1="9" x2="15.5" y2="9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span
        className={`audio-serif font-medium tracking-[0.18em] text-[var(--audio-ink)] leading-none ${
          compact ? 'text-[17px]' : 'text-[20px]'
        }`}
      >
        AUDIO
      </span>
    </span>
  );
}
