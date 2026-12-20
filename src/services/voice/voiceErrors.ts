import type { VoiceInputErrorCode } from './types';

export function mapSpeechRecognitionError(errorCode: string): {
  code: VoiceInputErrorCode;
  message: string;
} {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'PERMISSION_DENIED',
        message:
          'Microphone permission was denied. Allow microphone access in your browser settings to use voice input.',
      };
    case 'audio-capture':
      return {
        code: 'NO_MICROPHONE',
        message:
          'No working microphone was detected. Connect an audio input device and try again.',
      };
    case 'no-speech':
      return {
        code: 'NO_SPEECH',
        message:
          'No speech was heard. Check your microphone level and try speaking again.',
      };
    case 'network':
      return {
        code: 'NETWORK',
        message:
          'Browser speech recognition could not connect. Check your connection or type your question.',
      };
    case 'aborted':
      return {
        code: 'ABORTED',
        message: 'Voice recording was cancelled.',
      };
    default:
      return {
        code: 'UNKNOWN',
        message:
          'Voice transcription stopped unexpectedly. You can retry or continue typing.',
      };
  }
}

export function mapMediaDeviceError(error: unknown): {
  code: VoiceInputErrorCode;
  message: string;
} {
  const errName =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';

  switch (errName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        code: 'PERMISSION_DENIED',
        message:
          'Microphone access was denied. Enable microphone permission in your browser settings to dictate questions.',
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return {
        code: 'NO_MICROPHONE',
        message:
          'No microphone device was found. Connect or select an audio input device and try again.',
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        code: 'AUDIO_CAPTURE',
        message:
          'The microphone is currently unavailable or in use by another application.',
      };
    default:
      return {
        code: 'UNKNOWN',
        message:
          'Could not access the microphone. Check your browser audio permissions and try again.',
      };
  }
}

export function mapSpeechSynthesisError(errorCode: string): string {
  switch (errorCode) {
    case 'audio-busy':
      return 'Audio output is currently busy. Stop other audio and try again.';
    case 'audio-hardware':
      return 'No audio output device is available right now.';
    case 'voice-unavailable':
    case 'language-unavailable':
      return 'The selected voice or language is unavailable. Choose another voice in Settings.';
    case 'synthesis-unavailable':
      return 'Speech synthesis is unavailable in this browser.';
    case 'not-allowed':
      return 'Audio playback was blocked by the browser. Click Play to start reading aloud.';
    case 'network':
      return 'A network voice failed to load. Select a local voice in Settings and retry.';
    default:
      return 'Unable to play speech right now. Please try again.';
  }
}

/**
 * Merges transcribed speech cleanly with an existing draft without discarding
 * text the user had already typed.
 */
export function mergeTranscriptIntoDraft(
  baseDraft: string,
  spokenText: string
): string {
  const spoken = spokenText.replace(/\s+/g, ' ').trim();
  if (!spoken) {
    return baseDraft;
  }
  const trimmedBase = baseDraft.trimEnd();
  if (!trimmedBase) {
    return spoken;
  }
  const needsSpace = !/[\s\n]$/.test(baseDraft);
  return needsSpace ? `${trimmedBase} ${spoken}` : `${baseDraft}${spoken}`;
}
