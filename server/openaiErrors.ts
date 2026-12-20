import { normalizeProviderError } from './providerErrors.ts';
import type { NormalizedError } from './types.ts';

export function normalizeOpenAIError(error: unknown): NormalizedError {
  return normalizeProviderError('OpenAI', error);
}
