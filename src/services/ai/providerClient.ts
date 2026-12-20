import type {
  AssistantResponsePayload,
  ConversationTurnInput,
  LiveProviderId,
  ProviderStatusDTO,
} from './types';

export class ProviderClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly providerId?: LiveProviderId;

  constructor(message: string, status: number, code: string, providerId?: LiveProviderId) {
    super(message);
    this.name = 'ProviderClientError';
    this.status = status;
    this.code = code;
    this.providerId = providerId;
  }
}

async function parseErrorResponse(
  response: Response,
  providerId?: LiveProviderId
): Promise<ProviderClientError> {
  try {
    const data = (await response.json()) as { message?: unknown; code?: unknown };
    const message =
      typeof data.message === 'string' && data.message.trim().length > 0
        ? data.message
        : 'Unable to complete the request to the selected AI provider.';
    const code = typeof data.code === 'string' ? data.code : 'SERVER_ERROR';
    return new ProviderClientError(message, response.status, code, providerId);
  } catch {
    return new ProviderClientError(
      'Unable to communicate with the AUDIO server. Check that it is running and retry.',
      response.status,
      'NETWORK_ERROR',
      providerId
    );
  }
}

export async function fetchAllProviderStatuses(): Promise<
  Record<LiveProviderId, ProviderStatusDTO>
> {
  const response = await fetch('/api/providers', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const data = (await response.json()) as { providers?: ProviderStatusDTO[] };
  const map: Partial<Record<LiveProviderId, ProviderStatusDTO>> = {};
  for (const item of data.providers ?? []) {
    map[item.providerId] = item;
  }
  return map as Record<LiveProviderId, ProviderStatusDTO>;
}

export async function fetchProviderStatus(
  providerId: LiveProviderId
): Promise<ProviderStatusDTO> {
  const response = await fetch(`/api/providers/${providerId}/status`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response, providerId);
  }
  return (await response.json()) as ProviderStatusDTO;
}

export async function saveAndValidateProviderKey(
  providerId: LiveProviderId,
  apiKey: string
): Promise<ProviderStatusDTO> {
  const response = await fetch(`/api/providers/${providerId}/key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response, providerId);
  }
  return (await response.json()) as ProviderStatusDTO;
}

export async function removeProviderKey(
  providerId: LiveProviderId
): Promise<ProviderStatusDTO> {
  const response = await fetch(`/api/providers/${providerId}/key`, {
    method: 'DELETE',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response, providerId);
  }
  return (await response.json()) as ProviderStatusDTO;
}

export async function updateProviderModel(
  providerId: LiveProviderId,
  model: string
): Promise<ProviderStatusDTO> {
  const response = await fetch(`/api/providers/${providerId}/model`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await parseErrorResponse(response, providerId);
  }
  return (await response.json()) as ProviderStatusDTO;
}

export async function sendProviderConversation(
  providerId: LiveProviderId,
  messages: ConversationTurnInput[]
): Promise<AssistantResponsePayload> {
  let response: Response;
  try {
    response = await fetch(`/api/chat/${providerId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      cache: 'no-store',
    });
  } catch {
    throw new ProviderClientError(
      'Network error while reaching the AUDIO server. Check your connection and retry.',
      503,
      'NETWORK_ERROR',
      providerId
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response, providerId);
  }

  const payload = (await response.json()) as AssistantResponsePayload;
  if (!payload || (!payload.rawText && !payload.summary)) {
    throw new ProviderClientError(
      'The selected provider returned an empty response. Please retry your inquiry.',
      502,
      'EMPTY_RESPONSE',
      providerId
    );
  }

  return payload;
}
