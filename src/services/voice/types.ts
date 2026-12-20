import type { AnswerDisplayMode, PlaybackSpeed } from '../../types/audio';

export type VoiceInputStatus =
  | 'idle'
  | 'requesting-permission'
  | 'listening'
  | 'processing'
  | 'success'
  | 'error';

export type VoiceInputErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'NO_MICROPHONE'
  | 'AUDIO_CAPTURE'
  | 'NO_SPEECH'
  | 'NETWORK'
  | 'ABORTED'
  | 'UNKNOWN';

export interface VoiceInputState {
  status: VoiceInputStatus;
  errorCode: VoiceInputErrorCode | null;
  errorMessage: string | null;
  interimTranscript: string;
  finalTranscript: string;
  isSupported: boolean;
}

export type SpeechPlaybackStatus = 'idle' | 'speaking' | 'paused' | 'error';

export type SpeechReadingMode = AnswerDisplayMode;

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
  isDefault: boolean;
}

export interface SpeechPlaybackRequest {
  messageId: string;
  conversationId: string;
  readingMode: SpeechReadingMode;
  title: string;
  text: string;
  speed: PlaybackSpeed;
  voiceURI: string;
  language: string;
}

export interface SpeechPlaybackState {
  status: SpeechPlaybackStatus;
  messageId: string | null;
  conversationId: string | null;
  readingMode: SpeechReadingMode;
  title: string | null;
  currentCharIndex: number;
  totalChars: number;
  elapsedSeconds: number;
  durationSeconds: number;
  errorMessage: string | null;
  isSupported: boolean;
}

export interface SpeechLanguageOption {
  code: string;
  label: string;
}

export const SUPPORTED_SPEECH_LANGUAGES: readonly SpeechLanguageOption[] = [
  { code: 'auto', label: 'Auto (browser default)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'it-IT', label: 'Italian' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'ja-JP', label: 'Japanese' },
  { code: 'ko-KR', label: 'Korean' },
  { code: 'zh-CN', label: 'Chinese (Simplified)' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ta-IN', label: 'Tamil' },
];

export const INITIAL_VOICE_INPUT_STATE: VoiceInputState = {
  status: 'idle',
  errorCode: null,
  errorMessage: null,
  interimTranscript: '',
  finalTranscript: '',
  isSupported: false,
};

export const INITIAL_SPEECH_PLAYBACK_STATE: SpeechPlaybackState = {
  status: 'idle',
  messageId: null,
  conversationId: null,
  readingMode: 'summary',
  title: null,
  currentCharIndex: 0,
  totalChars: 0,
  elapsedSeconds: 0,
  durationSeconds: 0,
  errorMessage: null,
  isSupported: false,
};
