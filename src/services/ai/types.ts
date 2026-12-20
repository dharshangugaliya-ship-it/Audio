export type ProviderId = 'anthropic' | 'openai' | 'google' | 'local';

export interface AIProvider {
  id: ProviderId;
  name: string;
  vendor: string;
  modelLabel: string;
  apiStatus: 'not_connected';
  description: string;
}

export interface AssistantResponsePayload {
  summary: string;
  headline: string;
  fullSections: {
    heading?: string;
    body: string;
  }[];
  audioDurationSeconds: number;
  note: string;
}

export interface MessageAttachment {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
}

export type MessageStatus = 'ready' | 'loading' | 'error';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  createdAt: string;
  providerId: ProviderId;
  text: string;
  response?: AssistantResponsePayload;
  attachments?: MessageAttachment[];
  status?: MessageStatus;
  errorMessage?: string;
  isSample?: boolean;
}

export interface SampleConversationSeed {
  id: string;
  title: string;
  providerId: ProviderId;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface AIRequestContext {
  prompt: string;
  providerId: ProviderId;
  conversationId: string;
}

export interface AIAdapter {
  readonly mode: 'phase1_sample';
  generateResponse(context: AIRequestContext): AssistantResponsePayload;
}
