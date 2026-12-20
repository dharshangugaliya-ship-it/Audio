import { mapMediaDeviceError, mapSpeechRecognitionError } from './voiceErrors';
import type { VoiceInputErrorCode, VoiceInputStatus } from './types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export interface VoiceInputCallbacks {
  onStatusChange: (status: VoiceInputStatus) => void;
  onTranscriptUpdate: (finalText: string, interimText: string) => void;
  onComplete: (finalText: string) => void;
  onError: (code: VoiceInputErrorCode, message: string) => void;
  onCancel: () => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

/**
 * Modular browser speech-to-text controller.
 * Uses only the browser's built-in SpeechRecognition interface and never sends
 * microphone audio to any configured AI provider backend.
 */
export class VoiceInputService {
  private recognition: SpeechRecognitionInstance | null = null;
  private isCancelled = false;
  private isStopping = false;
  private sessionToken = 0;
  private collectedFinal = '';
  private latestInterim = '';
  private hadError = false;
  private callbacks: VoiceInputCallbacks | null = null;

  public async start(language: string, callbacks: VoiceInputCallbacks): Promise<void> {
    this.cleanupRecognition();
    this.sessionToken += 1;
    const token = this.sessionToken;
    this.isCancelled = false;
    this.isStopping = false;
    this.collectedFinal = '';
    this.latestInterim = '';
    this.hadError = false;
    this.callbacks = callbacks;

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      callbacks.onError(
        'UNSUPPORTED',
        'Voice input is not supported in this browser. Try Chrome, Edge, or Safari, or type your question.'
      );
      return;
    }

    // Probe microphone availability & permissions explicitly so unavailable
    // devices and denied permissions surface clear, actionable feedback.
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      callbacks.onStatusChange('requesting-permission');
      try {
        const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        probeStream.getTracks().forEach((track) => track.stop());
      } catch (error) {
        if (token !== this.sessionToken || this.isCancelled) {
          return;
        }
        const mapped = mapMediaDeviceError(error);
        callbacks.onError(mapped.code, mapped.message);
        return;
      }
    }

    if (token !== this.sessionToken || this.isCancelled) {
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      if (language && language !== 'auto') {
        recognition.lang = language;
      } else if (typeof navigator !== 'undefined' && navigator.language) {
        recognition.lang = navigator.language;
      }

      recognition.onstart = () => {
        if (token !== this.sessionToken || this.isCancelled) {
          return;
        }
        this.callbacks?.onStatusChange('listening');
      };

      recognition.onresult = (event) => {
        if (token !== this.sessionToken || this.isCancelled) {
          return;
        }
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const chunk = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += chunk;
          } else {
            interimText += chunk;
          }
        }
        this.collectedFinal = finalText.trim();
        this.latestInterim = interimText.trim();
        this.callbacks?.onTranscriptUpdate(this.collectedFinal, this.latestInterim);
      };

      recognition.onerror = (event) => {
        if (token !== this.sessionToken) {
          return;
        }
        if (this.isCancelled || event.error === 'aborted') {
          return;
        }
        this.hadError = true;
        const mapped = mapSpeechRecognitionError(event.error);
        this.callbacks?.onError(mapped.code, mapped.message);
      };

      recognition.onend = () => {
        if (token !== this.sessionToken) {
          return;
        }
        this.recognition = null;
        if (this.isCancelled) {
          return;
        }
        if (this.hadError) {
          return;
        }
        const merged = [this.collectedFinal, this.latestInterim]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (this.isStopping) {
          this.isStopping = false;
        }
        this.callbacks?.onComplete(merged);
      };

      this.recognition = recognition;
      recognition.start();
    } catch {
      if (token !== this.sessionToken || this.isCancelled) {
        return;
      }
      this.recognition = null;
      callbacks.onError(
        'AUDIO_CAPTURE',
        'Unable to start voice recognition. Please verify your microphone and retry.'
      );
    }
  }

  public stop(): void {
    if (!this.recognition || this.isCancelled) {
      return;
    }
    this.isStopping = true;
    this.callbacks?.onStatusChange('processing');
    try {
      this.recognition.stop();
    } catch {
      const merged = [this.collectedFinal, this.latestInterim]
        .filter(Boolean)
        .join(' ')
        .trim();
      this.cleanupRecognition();
      this.callbacks?.onComplete(merged);
    }
  }

  public cancel(): void {
    this.isCancelled = true;
    this.isStopping = false;
    this.sessionToken += 1;
    const activeCallbacks = this.callbacks;
    this.cleanupRecognition();
    this.collectedFinal = '';
    this.latestInterim = '';
    activeCallbacks?.onCancel();
  }

  public dispose(): void {
    this.isCancelled = true;
    this.sessionToken += 1;
    this.cleanupRecognition();
    this.callbacks = null;
  }

  private cleanupRecognition(): void {
    if (!this.recognition) {
      return;
    }
    const instance = this.recognition;
    this.recognition = null;
    instance.onstart = null;
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    try {
      instance.abort();
    } catch {
      // Ignore abort errors on already-ended instances.
    }
  }
}
