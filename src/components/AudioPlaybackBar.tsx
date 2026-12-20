import { Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { formatDuration } from '../lib/conversationUtils';
import type { SpeechPlaybackState, SpeechReadingMode } from '../services/voice';
import { PLAYBACK_SPEED_OPTIONS, type PlaybackSpeed } from '../types/audio';

interface AudioPlaybackBarProps {
  title: string;
  targetMessageId: string;
  durationSeconds: number;
  speed: PlaybackSpeed;
  playbackState: SpeechPlaybackState;
  readingMode: SpeechReadingMode;
  onReadingModeChange: (mode: SpeechReadingMode) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReplay: () => void;
}

export function AudioPlaybackBar({
  title,
  targetMessageId,
  durationSeconds,
  speed,
  playbackState,
  readingMode,
  onReadingModeChange,
  onSpeedChange,
  onPlay,
  onPause,
  onResume,
  onStop,
  onReplay,
}: AudioPlaybackBarProps) {
  const isThisMessageActive = playbackState.messageId === targetMessageId;
  const isOtherMessageActive =
    playbackState.messageId !== null && playbackState.messageId !== targetMessageId;
  const isSpeaking =
    (isThisMessageActive || isOtherMessageActive) && playbackState.status === 'speaking';
  const isPaused =
    (isThisMessageActive || isOtherMessageActive) && playbackState.status === 'paused';
  const hasActiveSession = isSpeaking || isPaused;

  const displayTitle =
    hasActiveSession && playbackState.title ? playbackState.title : title;
  const displayDuration =
    hasActiveSession && playbackState.durationSeconds > 0
      ? playbackState.durationSeconds
      : durationSeconds;
  const displayElapsed = hasActiveSession ? playbackState.elapsedSeconds : 0;

  const progressRatio =
    hasActiveSession && playbackState.totalChars > 0
      ? Math.max(
          displayDuration > 0 ? displayElapsed / displayDuration : 0,
          playbackState.currentCharIndex / playbackState.totalChars
        )
      : displayDuration > 0
        ? displayElapsed / displayDuration
        : 0;
  const clampedPercent = Math.min(100, Math.max(0, Math.round(progressRatio * 100)));

  const effectiveMode = hasActiveSession ? playbackState.readingMode : readingMode;
  const canPlay = playbackState.isSupported;

  function handlePrimaryToggle() {
    if (isSpeaking) {
      onPause();
      return;
    }
    if (isPaused) {
      onResume();
      return;
    }
    onPlay();
  }

  return (
    <div
      data-testid="audio-playback-bar"
      aria-label="Audio playback controls"
      className="space-y-1.5"
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 py-2 px-3 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] min-w-0">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="playback-primary-button"
            onClick={handlePrimaryToggle}
            disabled={!canPlay}
            aria-label={isSpeaking ? 'Pause reading' : isPaused ? 'Resume reading' : 'Play response aloud'}
            title={isSpeaking ? 'Pause' : isPaused ? 'Resume' : 'Play'}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[var(--audio-ink)] bg-[var(--audio-ink)] text-[var(--audio-surface)] hover:opacity-85 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center shrink-0 audio-panel-transition"
          >
            {isSpeaking ? (
              <Pause size={12} strokeWidth={1.9} />
            ) : (
              <Play size={12} strokeWidth={1.75} className="translate-x-[0.5px]" />
            )}
          </button>

          <button
            type="button"
            data-testid="playback-stop-button"
            onClick={onStop}
            disabled={!hasActiveSession}
            aria-label="Stop reading"
            title="Stop"
            className="w-7 h-7 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 audio-panel-transition"
          >
            <Square size={11} strokeWidth={1.7} />
          </button>

          <button
            type="button"
            data-testid="playback-replay-button"
            onClick={onReplay}
            disabled={!canPlay}
            aria-label="Replay response"
            title="Replay"
            className="w-7 h-7 rounded-md text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 audio-panel-transition"
          >
            <RotateCcw size={12.5} strokeWidth={1.6} />
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-2 min-w-0 shrink">
          {isSpeaking ? (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[var(--audio-accent)] shrink-0"
            />
          ) : (
            <Volume2 size={13} strokeWidth={1.6} className="text-[var(--audio-ink-muted)] shrink-0" />
          )}
          <span
            data-testid="playback-status-label"
            title={displayTitle}
            className={`text-[12px] truncate max-w-[165px] ${
              isSpeaking
                ? 'text-[var(--audio-accent)] font-medium'
                : 'text-[var(--audio-ink-secondary)]'
            }`}
          >
            {isSpeaking ? 'Speaking' : isPaused ? 'Paused' : displayTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[78px]">
          <div
            aria-hidden="true"
            className="relative flex-1 h-px bg-[var(--audio-border-strong)]/55"
          >
            <div
              className="absolute left-0 top-0 h-px bg-[var(--audio-accent)] transition-all duration-150"
              style={{ width: `${clampedPercent}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[var(--audio-accent)] transition-all duration-150"
              style={{ left: `${clampedPercent}%` }}
            />
          </div>
          <span
            data-testid="playback-timer"
            className="audio-mono text-[11px] text-[var(--audio-ink-muted)] whitespace-nowrap shrink-0"
          >
            {formatDuration(displayElapsed)} / {formatDuration(displayDuration)}
          </span>
        </div>

        <div
          role="group"
          aria-label="Speech reading source"
          className="inline-flex p-0.5 rounded border border-[var(--audio-border)] bg-[var(--audio-surface)] shrink-0"
        >
          {(
            [
              { id: 'summary', label: 'Summary' },
              { id: 'full', label: 'Full' },
            ] as { id: SpeechReadingMode; label: string }[]
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              data-testid={`playback-mode-${option.id}`}
              aria-pressed={effectiveMode === option.id}
              onClick={() => onReadingModeChange(option.id)}
              className={`px-2 py-0.5 rounded-[3px] text-[11px] font-medium audio-panel-transition whitespace-nowrap ${
                effectiveMode === option.id
                  ? 'bg-[var(--audio-surface-subtle)] text-[var(--audio-ink)]'
                  : 'text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <label htmlFor="audio-playback-speed" className="sr-only">
          Playback speed
        </label>
        <select
          id="audio-playback-speed"
          data-testid="playback-speed-select"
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

      {playbackState.status === 'error' && playbackState.errorMessage && (
        <p role="alert" className="text-[11.5px] text-[var(--audio-ink-secondary)] px-1">
          {playbackState.errorMessage}
        </p>
      )}
    </div>
  );
}
