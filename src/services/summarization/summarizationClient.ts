import type { StructuredSummary, SummarizeRequestPayload } from './types';

export class SummarizationClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'SummarizationClientError';
    this.status = status;
    this.code = code;
  }
}

export async function requestStructuredSummary(
  payload: SummarizeRequestPayload
): Promise<StructuredSummary> {
  let response: Response;
  try {
    response = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
  } catch {
    throw new SummarizationClientError(
      'Network error while reaching the summarization service. Please retry.',
      503,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    try {
      const data = (await response.json()) as { message?: unknown; code?: unknown };
      const message =
        typeof data.message === 'string' && data.message.trim().length > 0
          ? data.message
          : 'Unable to summarize this response right now.';
      const code = typeof data.code === 'string' ? data.code : 'SERVER_ERROR';
      throw new SummarizationClientError(message, response.status, code);
    } catch (err) {
      if (err instanceof SummarizationClientError) {
        throw err;
      }
      throw new SummarizationClientError(
        'Unable to summarize this response right now. Please retry.',
        response.status,
        'SERVER_ERROR'
      );
    }
  }

  const summary = (await response.json()) as StructuredSummary;
  if (!summary || !summary.title || !summary.overview) {
    throw new SummarizationClientError(
      'The summarization engine returned an incomplete result. Please retry.',
      502,
      'EMPTY_RESPONSE'
    );
  }

  return summary;
}
