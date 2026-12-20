import type { ProviderStatusDTO } from './types.ts';

interface RuntimeCredential {
  apiKey: string;
  validatedAt: string;
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

// Strictly in-memory runtime credential store. Never persisted to disk or logged.
let runtimeOpenAICredential: RuntimeCredential | null = null;

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length < 8) {
    return '••••';
  }
  return `••••${trimmed.slice(-4)}`;
}

export function getConfiguredOpenAIModel(): string {
  const envModel = process.env.OPENAI_MODEL?.trim();
  return envModel && envModel.length > 0 ? envModel : DEFAULT_OPENAI_MODEL;
}

export function getActiveOpenAIKey(): { apiKey: string | null; source: 'env' | 'runtime' | 'none' } {
  if (runtimeOpenAICredential?.apiKey) {
    return { apiKey: runtimeOpenAICredential.apiKey, source: 'runtime' };
  }
  const envKey = process.env.OPENAI_API_KEY?.trim();
  if (envKey && envKey.length > 0) {
    return { apiKey: envKey, source: 'env' };
  }
  return { apiKey: null, source: 'none' };
}

export function setRuntimeOpenAIKey(apiKey: string): ProviderStatusDTO {
  runtimeOpenAICredential = {
    apiKey: apiKey.trim(),
    validatedAt: new Date().toISOString(),
  };
  return getOpenAIStatus();
}

export function clearRuntimeOpenAIKey(): ProviderStatusDTO {
  runtimeOpenAICredential = null;
  return getOpenAIStatus();
}

export function getOpenAIStatus(): ProviderStatusDTO {
  const model = getConfiguredOpenAIModel();
  if (runtimeOpenAICredential?.apiKey) {
    return {
      providerId: 'openai',
      configured: true,
      source: 'runtime',
      maskedHint: maskApiKey(runtimeOpenAICredential.apiKey),
      model,
      validatedAt: runtimeOpenAICredential.validatedAt,
    };
  }

  const envKey = process.env.OPENAI_API_KEY?.trim();
  if (envKey && envKey.length > 0) {
    return {
      providerId: 'openai',
      configured: true,
      source: 'env',
      maskedHint: maskApiKey(envKey),
      model,
      validatedAt: null,
    };
  }

  return {
    providerId: 'openai',
    configured: false,
    source: 'none',
    maskedHint: null,
    model,
    validatedAt: null,
  };
}
