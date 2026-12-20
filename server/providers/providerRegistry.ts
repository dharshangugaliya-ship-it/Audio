import { anthropicServerAdapter } from './anthropicAdapter.ts';
import { geminiServerAdapter } from './geminiAdapter.ts';
import { openaiServerAdapter } from './openaiAdapter.ts';
import { xaiServerAdapter } from './xaiAdapter.ts';
import type { ProviderServerAdapter, ServerProviderId } from '../types.ts';

const ADAPTERS: Record<ServerProviderId, ProviderServerAdapter> = {
  openai: openaiServerAdapter,
  anthropic: anthropicServerAdapter,
  xai: xaiServerAdapter,
  google: geminiServerAdapter,
};

let initialized = false;

export function initializeServerProviders(): void {
  if (initialized) {
    return;
  }
  for (const adapter of Object.values(ADAPTERS)) {
    adapter.initialize();
  }
  initialized = true;
}

export function getServerProviderAdapter(providerId: ServerProviderId): ProviderServerAdapter {
  return ADAPTERS[providerId];
}

export function listServerProviderAdapters(): ProviderServerAdapter[] {
  return Object.values(ADAPTERS);
}
