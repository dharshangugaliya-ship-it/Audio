import type { NormalizedError } from './types.ts';

interface ErrorLike {
  status?: number;
  code?: string;
  type?: string;
  name?: string;
  message?: string;
  error?: {
    code?: string;
    type?: string;
    message?: string;
  };
}

export function normalizeOpenAIError(error: unknown): NormalizedError {
  const err = (typeof error === 'object' && error !== null ? error : {}) as ErrorLike;
  const status = typeof err.status === 'number' ? err.status : undefined;
  const code = String(err.code ?? err.error?.code ?? '').toLowerCase();
  const type = String(err.type ?? err.error?.type ?? '').toLowerCase();
  const name = String(err.name ?? '').toLowerCase();
  const rawMessage = String(err.message ?? err.error?.message ?? '').toLowerCase();

  if (code === 'empty_response') {
    return {
      status: 502,
      code: 'EMPTY_RESPONSE',
      message: 'OpenAI returned an empty response. Please retry your inquiry.',
    };
  }

  if (
    code === 'insufficient_quota' ||
    type === 'insufficient_quota' ||
    rawMessage.includes('insufficient_quota') ||
    rawMessage.includes('exceeded your current quota') ||
    rawMessage.includes('billing') ||
    status === 402
  ) {
    return {
      status: 402,
      code: 'INSUFFICIENT_CREDITS',
      message:
        'Your OpenAI account does not have sufficient API credits or active billing. Check your billing balance in OpenAI and try again.',
    };
  }

  if (
    status === 401 ||
    code === 'invalid_api_key' ||
    name === 'authenticationerror' ||
    rawMessage.includes('incorrect api key') ||
    rawMessage.includes('invalid api key')
  ) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      message:
        'This OpenAI API key was rejected. Verify the key in Settings and ensure it has not expired or been revoked.',
    };
  }

  if (status === 403) {
    return {
      status: 403,
      code: 'INVALID_KEY',
      message:
        'This OpenAI API key does not have permission for the requested model or endpoint.',
    };
  }

  if (status === 429 || name === 'ratelimiterror' || code === 'rate_limit_exceeded') {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message:
        'OpenAI rate limit reached. Wait a moment before retrying your inquiry.',
    };
  }

  if (
    name === 'apiconnectionerror' ||
    name === 'apiconnectiontimeouterror' ||
    code === 'enotfound' ||
    code === 'econnrefused' ||
    code === 'etimedout' ||
    rawMessage.includes('connection error') ||
    rawMessage.includes('timed out') ||
    rawMessage.includes('network')
  ) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      message:
        'Could not reach OpenAI due to a network error or timeout. Check your connection and retry.',
    };
  }

  if (status && status >= 500) {
    return {
      status: 502,
      code: 'SERVER_ERROR',
      message:
        'OpenAI encountered a temporary server error. Please retry in a few moments.',
    };
  }

  if (status === 400 || status === 404) {
    return {
      status,
      code: 'BAD_REQUEST',
      message:
        'OpenAI could not process this request with the configured model. Check your settings and try again.',
    };
  }

  return {
    status: 500,
    code: 'SERVER_ERROR',
    message:
      'An unexpected error occurred while communicating with OpenAI. Please retry.',
  };
}
