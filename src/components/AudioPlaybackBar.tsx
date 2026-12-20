import { Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { formatDuration } from '../lib/conversationUtils';
import { PLAYBACK_SPEED_OPTIONS, type PlaybackSpeed } from '../types/audio';

interface AudioPlaybackBarProps {
  title: string;
  durationSeconds: number;
  speed: PlaybackSpeed;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onAttemptPlayback: () => void;
}

export function AudioPlaybackBar({
  title,
  durationSeconds,
  speed,
  onSpeedChange,
  onAttemptPlayback,
}: AudioPlaybackBarProps) {
  return (
    <div
      data-testid="audio-playback-bar"
      aria-label="Audio playback controls preview"
      className="flex items-center justify-between gap-2.5 sm:gap-3 py-2 px-3 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] min-w-0"
    >
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onAttemptPlayback}
          aria-label="Play audio preview (not connected)"
          title="Play"
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[var(--audio-ink)] bg-[var(--audio-ink)] text-[var(--audio-surface)] hover:opacity-85 flex items-center justify-center shrink-0 audio-panel-transition"
        >
          <Play size={12} strokeWidth={1.75} className="translate-x-[0.5px]" />
        </button>

        <button
          type="button"
          onClick={onAttemptPlayback}
          aria-label="Pause audio preview (not connected)"
          title="Pause"
          className="w-7 h-7 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center shrink-0 audio-panel-transition"
        >
          <Pause size={13} strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={onAttemptPlayback}
          aria-label="Stop audio preview (not connected)"
          title="Stop"
          className="w-7 h-7 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center shrink-0 audio-panel-transition"
        >
          <Square size={11} strokeWidth={1.7} />
        </button>

        <button
          type="button"
          onClick={onAttemptPlayback}
          aria-label="Restart audio preview (not connected)"
          title="Restart"
          className="w-7 h-7 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center shrink-0 audio-panel-transition"
        >
          <RotateCcw size={12.5} strokeWidth={1.6} />
        </button>
      </div>

      <div className="hidden lg:flex items-center gap-2 min-w-0 shrink">
        <Volume2 size={13} strokeWidth={1.6} className="text-[var(--audio-ink-muted)] shrink-0" />
        <span
          title={title}
          className="text-[12px] text-[var(--audio-ink-secondary)] truncate max-w-[165px]"
        >
          {title}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-1 min-w-[68px]">
        <div
          aria-hidden="true"
          className="relative flex-1 h-px bg-[var(--audio-border-strong)]/60"
        >
          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[var(--audio-accent)]" />
        </div>
        <span className="audio-mono text-[11px] text-[var(--audio-ink-muted)] whitespace-nowrap shrink-0">
          0:00 / {formatDuration(durationSeconds)}
        </span>
      </div>

      <label htmlFor="audio-playback-speed" className="sr-only">
        Playback speed
      </label>
      <select
        id="audio-playback-speed"
        value={speed}
        onChange={(event) => onSpeedChange(event.target.value as PlaybackSpeed)}
        aria-label="Playback speed"
        className="audio-mono text-[11px] text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] bg-[var(--audio-surface)] border border-[var(--audio-border)] rounded px-1.5 py-1 focus:border-[var(--audio-border-strong)] focus:outline-none shrink-0"
      >
        {PLAYBACK_SPEED_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
