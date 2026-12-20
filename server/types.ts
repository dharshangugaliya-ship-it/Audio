export type ServerProviderId = 'openai' | 'anthropic' | 'xai' | 'google';

export const SERVER_PROVIDER_IDS: readonly ServerProviderId[] = [
  'openai',
  'anthropic',
  'xai',
  'google',
];

export function isServerProviderId(value: unknown): value is ServerProviderId {
  return value === 'openai' || value === 'anthropic' || value === 'xai' || value === 'google';
}

export type CredentialSource = 'env' | 'runtime' | 'none';

export interface ProviderStatusDTO {
  providerId: ServerProviderId;
  displayName: string;
  vendor: string;
  configured: boolean;
  source: CredentialSource;
  maskedHint: string | null;
  model: string;
  availableModels: string[];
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
  origin: ServerProviderId;
}

export interface ProviderServerAdapter {
  readonly id: ServerProviderId;
  readonly displayName: string;
  readonly vendor: string;
  initialize(): void;
  getModel(): string;
  validateApiKey(apiKey: string): Promise<void>;
  generateResponse(options: {
    apiKey: string;
    model: string;
    messages: IncomingChatMessage[];
  }): Promise<LiveResponsePayload>;
  normalizeError(error: unknown): NormalizedError;
}
