export type ServerProviderId = 'openai';

export type CredentialSource = 'env' | 'runtime' | 'none';

export interface ProviderStatusDTO {
  providerId: ServerProviderId;
  configured: boolean;
  source: CredentialSource;
  maskedHint: string | null;
  model: string;
  validatedAt: string | null;
}

export interface IncomingChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface NormalizedError {
  status: number;
  code:
    | 'MISSING_KEY'
    | 'INVALID_KEY'
    | 'INSUFFICIENT_CREDITS'
    | 'RATE_LIMIT'
    | 'NETWORK_ERROR'
    | 'SERVER_ERROR'
    | 'EMPTY_RESPONSE'
    | 'BAD_REQUEST';
  message: string;
}

export interface LiveResponsePayload {
  id: string;
  model: string;
  rawText: string;
  headline: string;
  summary: string;
  fullSections: {
    heading?: string;
    body: string;
  }[];
  audioDurationSeconds: number;
  note: string;
  origin: 'openai';
}

export interface ProviderServerAdapter {
  readonly id: ServerProviderId;
  validateApiKey(apiKey: string): Promise<void>;
  generateResponse(options: {
    apiKey: string;
    model: string;
    messages: IncomingChatMessage[];
  }): Promise<LiveResponsePayload>;
}
