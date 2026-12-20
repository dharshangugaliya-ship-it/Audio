import { SERVER_PROVIDER_IDS, type ProviderStatusDTO, type ServerProviderId } from './types.ts';

interface RuntimeCredential {
  apiKey: string;
  validatedAt: string;
}

interface ProviderConfigMeta {
  displayName: string;
  vendor: string;
  envKeyName: string;
  envModelName: string;
  defaultModel: string;
  availableModels: readonly string[];
}

const PROVIDER_META: Record<ServerProviderId, ProviderConfigMeta> = {
  openai: {
    displayName: 'GPT',
    vendor: 'OpenAI',
    envKeyName: 'OPENAI_API_KEY',
    envModelName: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini',
    availableModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  },
  anthropic: {
    displayName: 'Claude',
    vendor: 'Anthropic',
    envKeyName: 'ANTHROPIC_API_KEY',
    envModelName: 'ANTHROPIC_MODEL',
    defaultModel: 'claude-sonnet-5-5',
    availableModels: ['claude-sonnet-5-5', 'claude-opus-5', 'claude-haiku-4-5'],
  },
  xai: {
    displayName: 'Grok',
    vendor: 'xAI',
    envKeyName: 'XAI_API_KEY',
    envModelName: 'XAI_MODEL',
    defaultModel: 'grok-4.7',
    availableModels: [
      'grok-4.7',
      'grok-4.6',
      'grok-4.3',
      'grok-4.1-fast',
      'grok-3-mini-latest',
    ],
  },
  google: {
    displayName: 'Gemini',
    vendor: 'Google',
    envKeyName: 'GEMINI_API_KEY',
    envModelName: 'GEMINI_MODEL',
    defaultModel: 'gemini-helium',
    availableModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
  },
};

export interface CredentialPersistenceAdapter {
  saveKey(providerId: ServerProviderId, apiKey: string): void;
  deleteKey(providerId: ServerProviderId): void;
}

// Strictly isolated in-memory credential and model stores keyed by provider ID.
// Never persisted to plaintext disk and never logged. Desktop builds may attach
// an OS-encrypted vault (Electron safeStorage / Windows Credential Manager).
const runtimeCredentials = new Map<ServerProviderId, RuntimeCredential>();
const runtimeModels = new Map<ServerProviderId, string>();
let credentialPersistence: CredentialPersistenceAdapter | null = null;

export function registerCredentialPersistence(
  adapter: CredentialPersistenceAdapter | null
): void {
  credentialPersistence = adapter;
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length < 8) {
    return '••••';
  }
  return `••••${trimmed.slice(-4)}`;
}

export function getProviderVendorLabel(providerId: ServerProviderId): string {
  return PROVIDER_META[providerId].vendor;
}

export function getAvailableProviderModels(providerId: ServerProviderId): string[] {
  const meta = PROVIDER_META[providerId];
  const models = [...meta.availableModels];
  const envModel = process.env[meta.envModelName]?.trim();
  if (envModel && envModel.length > 0 && !models.includes(envModel)) {
    models.unshift(envModel);
  }
  return models;
}

export function getConfiguredProviderModel(providerId: ServerProviderId): string {
  const override = runtimeModels.get(providerId);
  if (override) {
    return override;
  }
  const meta = PROVIDER_META[providerId];
  const envModel = process.env[meta.envModelName]?.trim();
  return envModel && envModel.length > 0 ? envModel : meta.defaultModel;
}

export function setRuntimeProviderModel(
  providerId: ServerProviderId,
  model: string
): ProviderStatusDTO | null {
  const trimmed = model.trim();
  const allowed = getAvailableProviderModels(providerId);
  if (!trimmed || !allowed.includes(trimmed)) {
    return null;
  }
  runtimeModels.set(providerId, trimmed);
  return getProviderStatus(providerId);
}

export function clearRuntimeProviderModel(providerId: ServerProviderId): ProviderStatusDTO {
  runtimeModels.delete(providerId);
  return getProviderStatus(providerId);
}

export function getActiveProviderKey(
  providerId: ServerProviderId
): { apiKey: string | null; source: 'env' | 'runtime' | 'none' } {
  const runtime = runtimeCredentials.get(providerId);
  if (runtime?.apiKey) {
    return { apiKey: runtime.apiKey, source: 'runtime' };
  }
  const envKey = process.env[PROVIDER_META[providerId].envKeyName]?.trim();
  if (envKey && envKey.length > 0) {
    return { apiKey: envKey, source: 'env' };
  }
  return { apiKey: null, source: 'none' };
}

export function setRuntimeProviderKey(
  providerId: ServerProviderId,
  apiKey: string,
  options?: { skipPersistence?: boolean }
): ProviderStatusDTO {
  const trimmed = apiKey.trim();
  runtimeCredentials.set(providerId, {
    apiKey: trimmed,
    validatedAt: new Date().toISOString(),
  });
  if (!options?.skipPersistence && credentialPersistence) {
    try {
      credentialPersistence.saveKey(providerId, trimmed);
    } catch {
      // Keep active session key working even if OS vault write fails transiently.
    }
  }
  return getProviderStatus(providerId);
}

export function clearRuntimeProviderKey(
  providerId: ServerProviderId,
  options?: { skipPersistence?: boolean }
): ProviderStatusDTO {
  runtimeCredentials.delete(providerId);
  if (!options?.skipPersistence && credentialPersistence) {
    try {
      credentialPersistence.deleteKey(providerId);
    } catch {
      // Ignore vault delete errors after clearing in-memory state.
    }
  }
  return getProviderStatus(providerId);
}

export function getProviderStatus(providerId: ServerProviderId): ProviderStatusDTO {
  const meta = PROVIDER_META[providerId];
  const model = getConfiguredProviderModel(providerId);
  const availableModels = getAvailableProviderModels(providerId);
  const runtime = runtimeCredentials.get(providerId);

  if (runtime?.apiKey) {
    return {
      providerId,
      displayName: meta.displayName,
      vendor: meta.vendor,
      configured: true,
      source: 'runtime',
      maskedHint: maskApiKey(runtime.apiKey),
      model,
      availableModels,
      validatedAt: runtime.validatedAt,
    };
  }

  const envKey = process.env[meta.envKeyName]?.trim();
  if (envKey && envKey.length > 0) {
    return {
      providerId,
      displayName: meta.displayName,
      vendor: meta.vendor,
      configured: true,
      source: 'env',
      maskedHint: maskApiKey(envKey),
      model,
      availableModels,
      validatedAt: null,
    };
  }

  return {
    providerId,
    displayName: meta.displayName,
    vendor: meta.vendor,
    configured: false,
    source: 'none',
    maskedHint: null,
    model,
    availableModels,
    validatedAt: null,
  };
}

export function getAllProviderStatuses(): ProviderStatusDTO[] {
  return SERVER_PROVIDER_IDS.map((id) => getProviderStatus(id));
}

// Backward-compatible OpenAI-specific aliases delegating to the isolated universal store.
export function getConfiguredOpenAIModel(): string {
  return getConfiguredProviderModel('openai');
}

export function getActiveOpenAIKey() {
  return getActiveProviderKey('openai');
}

export function setRuntimeOpenAIKey(apiKey: string): ProviderStatusDTO {
  return setRuntimeProviderKey('openai', apiKey);
}

export function clearRuntimeOpenAIKey(): ProviderStatusDTO {
  return clearRuntimeProviderKey('openai');
}

export function getOpenAIStatus(): ProviderStatusDTO {
  return getProviderStatus('openai');
}
