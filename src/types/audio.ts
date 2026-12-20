import type { ChatMessage, ProviderId } from '../services/ai';

export type AssistantViewMode = 'compact' | 'expanded' | 'minimized';

export type ThemeMode = 'warm' | 'dark';

export type ReadingScale = 'standard' | 'comfortable';

export type AnswerDisplayMode = 'summary' | 'full';

export type PlaybackSpeed = '0.75×' | '1.0×' | '1.25×' | '1.5×' | '2.0×';

export const PLAYBACK_SPEED_OPTIONS: readonly PlaybackSpeed[] = [
  '0.75×',
  '1.0×',
  '1.25×',
  '1.5×',
  '2.0×',
];

export interface AttachmentMeta {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
}

export interface Conversation {
  id: string;
  title: string;
  providerId: ProviderId;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface UserPreferences {
  theme: ThemeMode;
  readingScale: ReadingScale;
  defaultAnswerView: AnswerDisplayMode;
  autoSpeech: boolean;
  readingSpeed: PlaybackSpeed;
  voiceURI: string;
  voiceLanguage: string;
  speechReadingMode: AnswerDisplayMode;
  autoSubmitVoice: boolean;
  defaultProviderId: ProviderId;
}

export type InlineNoticeKind =
  | 'microphone'
  | 'attachment'
  | 'audio'
  | 'validation'
  | 'error'
  | 'provider';

export interface InlineNotice {
  kind: InlineNoticeKind;
  title: string;
  detail: string;
}

export interface PanelPosition {
  x: number;
  y: number;
}
