import {
  estimateSpeechDurationSeconds,
  parsePlaybackSpeed,
  splitTextIntoSpeechChunks,
} from './speechText';
import { mapSpeechSynthesisError } from './voiceErrors';
import {
  INITIAL_SPEECH_PLAYBACK_STATE,
  type SpeechPlaybackRequest,
  type SpeechPlaybackState,
  type VoiceOption,
} from './types';
import type { PlaybackSpeed } from '../../types/audio';

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function listAvailableVoices(): VoiceOption[] {
  if (!isSpeechSynthesisSupported()) {
    return [];
  }
  const voices = window.speechSynthesis.getVoices();
  const seen = new Set<string>();
  const options: VoiceOption[] = [];

  for (const voice of voices) {
    const key = voice.voiceURI || `${voice.name}-${voice.lang}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    options.push({
      voiceURI: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      localService: voice.localService,
      isDefault: voice.default,
    });
  }

  return options.sort((a, b) => {
    if (a.isDefault && !b.isDefault) {
      return -1;
    }
    if (!a.isDefault && b.isDefault) {
      return 1;
    }
    return a.name.localeCompare(b.name);
  });
}

function resolveBrowserVoice(
  voiceURI: string,
  language: string
): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    return null;
  }
  if (voiceURI) {
    const exact = voices.find((voice) => voice.voiceURI === voiceURI);
    if (exact) {
      return exact;
    }
  }
  const targetLang =
    language && language !== 'auto'
      ? language.toLowerCase()
      : typeof navigator !== 'undefined' && navigator.language
        ? navigator.language.toLowerCase()
        : '';

  if (targetLang) {
    const exactLang = voices.find((voice) => voice.lang.toLowerCase() === targetLang);
    if (exactLang) {
      return exactLang;
    }
    const baseLang = targetLang.split('-')[0];
    const partialLang = voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(baseLang)
    );
    if (partialLang) {
      return partialLang;
    }
  }
  return voices.find((voice) => voice.default) ?? voices[0] ?? null;
}

type StateListener = (state: SpeechPlaybackState) => void;

/**
 * Single-session Web Speech synthesis controller.
 * Guarantees no overlapping playback, chunks long responses to prevent browser
 * stalls, and supports live speed updates, pause, resume, stop, and replay.
 */
export class SpeechSynthesisService {
  private listener: StateListener | null = null;
  private state: SpeechPlaybackState = {
    ...INITIAL_SPEECH_PLAYBACK_STATE,
    isSupported: isSpeechSynthesisSupported(),
  };
  private lastRequest: SpeechPlaybackRequest | null = null;
  private chunks: string[] = [];
  private chunkOffsets: number[] = [];
  private chunkIndex = 0;
  private sessionToken = 0;
  private tickTimer: number | null = null;
  private startedAtMs = 0;
  private pausedAccumulatedMs = 0;
  private pauseStartedAtMs: number | null = null;
  private currentSpeed: PlaybackSpeed = '1.0×';
  private currentVoiceURI = '';
  private currentLanguage = 'auto';

  public subscribe(listener: StateListener): () => void {
    this.listener = listener;
    listener(this.state);
    return () => {
      if (this.listener === listener) {
        this.listener = null;
      }
    };
  }

  public getState(): SpeechPlaybackState {
    return this.state;
  }

  public speak(request: SpeechPlaybackRequest): void {
    if (!isSpeechSynthesisSupported()) {
      this.emit({
        ...INITIAL_SPEECH_PLAYBACK_STATE,
        isSupported: false,
        status: 'error',
        errorMessage: 'Speech playback is not supported in this browser.',
      });
      return;
    }

    const cleanedText = request.text.trim();
    if (!cleanedText) {
      this.emit({
        ...this.state,
        status: 'error',
        messageId: request.messageId,
        conversationId: request.conversationId,
        readingMode: request.readingMode,
        errorMessage: 'There is no readable text available for this response.',
      });
      return;
    }

    this.cancelSynthesisOnly();
    this.sessionToken += 1;
    this.lastRequest = { ...request, text: cleanedText };
    this.currentSpeed = request.speed;
    this.currentVoiceURI = request.voiceURI;
    this.currentLanguage = request.language;
    this.chunks = splitTextIntoSpeechChunks(cleanedText, 220);
    this.chunkOffsets = [];
    let runningOffset = 0;
    for (const chunk of this.chunks) {
      this.chunkOffsets.push(runningOffset);
      runningOffset += chunk.length + 1;
    }
    this.chunkIndex = 0;
    this.startedAtMs = Date.now();
    this.pausedAccumulatedMs = 0;
    this.pauseStartedAtMs = null;

    const durationSeconds = estimateSpeechDurationSeconds(cleanedText, request.speed);

    this.emit({
      status: 'speaking',
      messageId: request.messageId,
      conversationId: request.conversationId,
      readingMode: request.readingMode,
      title: request.title,
      currentCharIndex: 0,
      totalChars: cleanedText.length,
      elapsedSeconds: 0,
      durationSeconds,
      errorMessage: null,
      isSupported: true,
    });

    this.startProgressTimer();
    this.speakCurrentChunk(this.sessionToken);
  }

  public pause(): void {
    if (!isSpeechSynthesisSupported() || this.state.status !== 'speaking') {
      return;
    }
    this.pauseStartedAtMs = Date.now();
    this.stopProgressTimer();
    try {
      window.speechSynthesis.pause();
    } catch {
      // Ignore if browser rejects pause transition.
    }
    this.emit({
      ...this.state,
      status: 'paused',
    });
  }

  public resume(): void {
    if (!isSpeechSynthesisSupported() || this.state.status !== 'paused') {
      return;
    }
    if (this.pauseStartedAtMs !== null) {
      this.pausedAccumulatedMs += Date.now() - this.pauseStartedAtMs;
      this.pauseStartedAtMs = null;
    }
    this.emit({
      ...this.state,
      status: 'speaking',
      errorMessage: null,
    });
    this.startProgressTimer();
    try {
      window.speechSynthesis.resume();
    } catch {
      // Fallback: replay current chunk if resume fails on this platform.
      this.speakCurrentChunk(this.sessionToken);
    }
  }

  public stop(): void {
    this.sessionToken += 1;
    this.cancelSynthesisOnly();
    this.stopProgressTimer();
    this.chunks = [];
    this.chunkOffsets = [];
    this.chunkIndex = 0;
    this.pauseStartedAtMs = null;
    this.pausedAccumulatedMs = 0;

    this.emit({
      ...INITIAL_SPEECH_PLAYBACK_STATE,
      readingMode: this.state.readingMode,
      isSupported: isSpeechSynthesisSupported(),
    });
  }

  public replay(): void {
    if (!this.lastRequest) {
      return;
    }
    this.speak({
      ...this.lastRequest,
      speed: this.currentSpeed,
      voiceURI: this.currentVoiceURI,
      language: this.currentLanguage,
    });
  }

  public setRate(speed: PlaybackSpeed): void {
    this.currentSpeed = speed;
    if (this.lastRequest) {
      this.lastRequest = { ...this.lastRequest, speed };
    }

    if (this.state.status !== 'speaking' && this.state.status !== 'paused') {
      return;
    }

    const totalText = this.lastRequest?.text ?? '';
    const updatedDuration = estimateSpeechDurationSeconds(totalText, speed);

    // SpeechSynthesisUtterance.rate cannot be changed mid-utterance in browsers;
    // restart the current chunk smoothly at the updated rate.
    const wasPaused = this.state.status === 'paused';
    this.sessionToken += 1;
    const token = this.sessionToken;
    this.cancelSynthesisOnly();

    this.emit({
      ...this.state,
      durationSeconds: updatedDuration,
      status: wasPaused ? 'paused' : 'speaking',
    });

    if (!wasPaused) {
      this.startProgressTimer();
      this.speakCurrentChunk(token);
    }
  }

  public setVoiceConfig(voiceURI: string, language: string): void {
    this.currentVoiceURI = voiceURI;
    this.currentLanguage = language;
    if (this.lastRequest) {
      this.lastRequest = { ...this.lastRequest, voiceURI, language };
    }
  }

  public dispose(): void {
    this.stop();
    this.listener = null;
  }

  private speakCurrentChunk(token: number): void {
    if (token !== this.sessionToken || !isSpeechSynthesisSupported()) {
      return;
    }

    const chunkText = this.chunks[this.chunkIndex];
    if (!chunkText) {
      this.finishPlayback();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunkText);
    utterance.rate = parsePlaybackSpeed(this.currentSpeed);
    const resolvedVoice = resolveBrowserVoice(this.currentVoiceURI, this.currentLanguage);
    if (resolvedVoice) {
      utterance.voice = resolvedVoice;
      utterance.lang = resolvedVoice.lang;
    } else if (this.currentLanguage && this.currentLanguage !== 'auto') {
      utterance.lang = this.currentLanguage;
    }

    const baseOffset = this.chunkOffsets[this.chunkIndex] ?? 0;

    utterance.onboundary = (event) => {
      if (token !== this.sessionToken) {
        return;
      }
      const nextCharIndex = Math.min(
        this.state.totalChars,
        baseOffset + (event.charIndex ?? 0)
      );
      if (nextCharIndex > this.state.currentCharIndex) {
        this.emit({
          ...this.state,
          currentCharIndex: nextCharIndex,
        });
      }
    };

    utterance.onend = () => {
      if (token !== this.sessionToken) {
        return;
      }
      this.chunkIndex += 1;
      if (this.chunkIndex < this.chunks.length) {
        const nextOffset = this.chunkOffsets[this.chunkIndex] ?? this.state.totalChars;
        this.emit({
          ...this.state,
          currentCharIndex: Math.min(this.state.totalChars, nextOffset),
        });
        this.speakCurrentChunk(token);
      } else {
        this.finishPlayback();
      }
    };

    utterance.onerror = (event) => {
      if (token !== this.sessionToken) {
        return;
      }
      // Browser emits "canceled" / "interrupted" when stop() or speak() cancels an active utterance.
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return;
      }
      this.stopProgressTimer();
      this.emit({
        ...this.state,
        status: 'error',
        errorMessage: mapSpeechSynthesisError(event.error),
      });
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      this.stopProgressTimer();
      this.emit({
        ...this.state,
        status: 'error',
        errorMessage: 'Unable to start speech synthesis in this browser.',
      });
    }
  }

  private finishPlayback(): void {
    this.stopProgressTimer();
    this.chunkIndex = 0;
    this.pauseStartedAtMs = null;
    this.pausedAccumulatedMs = 0;
    this.emit({
      ...INITIAL_SPEECH_PLAYBACK_STATE,
      readingMode: this.state.readingMode,
      durationSeconds: this.state.durationSeconds,
      isSupported: isSpeechSynthesisSupported(),
    });
  }

  private cancelSynthesisOnly(): void {
    if (!isSpeechSynthesisSupported()) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser cancel errors during teardown.
    }
  }

  private startProgressTimer(): void {
    this.stopProgressTimer();
    this.tickTimer = window.setInterval(() => {
      if (this.state.status !== 'speaking') {
        return;
      }
      const elapsedMs = Math.max(
        0,
        Date.now() - this.startedAtMs - this.pausedAccumulatedMs
      );
      const elapsedSeconds = Math.floor(elapsedMs / 1000);
      if (elapsedSeconds !== this.state.elapsedSeconds) {
        this.emit({
          ...this.state,
          elapsedSeconds:
            this.state.durationSeconds > 0
              ? Math.min(elapsedSeconds, this.state.durationSeconds)
              : elapsedSeconds,
        });
      }
    }, 250);
  }

  private stopProgressTimer(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private emit(nextState: SpeechPlaybackState): void {
    this.state = nextState;
    this.listener?.(nextState);
  }
}
