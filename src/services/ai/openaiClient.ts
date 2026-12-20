import type {
  AssistantResponsePayload,
  ConversationTurnInput,
  OpenAIProviderStatus,
} from './types';

export class OpenAIClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'OpenAIClientError';
    this.status = status;
    this.code = code;
  }
}

async function parseErrorResponse(response: Response): Promise<OpenAIClientError> {
  try {
    const data = (await response.json()) as { message?: unknown; code?: unknown };
    const message =
      typeof data.message === 'string' && data.message.trim().length > 0
        ? data.message
        : 'Unable to complete the request to OpenAI.';
    const code = typeof data.code === 'string' ? data.code : 'SERVER_ERROR';
    return new OpenAIClientError(message, response.status, code);
  } catch {
    return new OpenAIClientError(
      'Unable to communicate with the AUDIO server. Check that it is running and retry.',
      response.status,
      'NETWORK_ERROR'
    );
  }
}

export async function fetchOpenAIStatus(): Promise<OpenAIProviderStatus> {
  const response = await fetch('/api/providers/openai/status', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as OpenAIProviderStatus;
}

export async function saveAndValidateOpenAIKey(apiKey: string): Promise<OpenAIProviderStatus> {
  const response = await fetch('/api/providers/openai/key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as OpenAIProviderStatus;
}

export async function removeOpenAIKey(): Promise<OpenAIProviderStatus> {
  const response = await fetch('/api/providers/openai/key', {
    method: 'DELETE',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as OpenAIProviderStatus;
}

export async function sendOpenAIConversation(
  messages: ConversationTurnInput[]
): Promise<AssistantResponsePayload> {
  let response: Response;
  try {
    response = await fetch('/api/chat/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      cache: 'no-store',
    });
  } catch {
    throw new OpenAIClientError(
      'Network error while reaching the AUDIO server. Check your connection and retry.',
      503,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const payload = (await response.json()) as AssistantResponsePayload & { rawText?: string };
  if (!payload || (!payload.rawText && !payload.summary)) {
    throw new OpenAIClientError(
      'OpenAI returned an empty response. Please retry your inquiry.',
      502,
      'EMPTY_RESPONSE'
    );
  }

  return payload;
}
