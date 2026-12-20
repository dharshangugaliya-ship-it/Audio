import type { AIProvider, ProviderId } from './types';

export const AI_PROVIDERS: readonly AIProvider[] = [
  {
    id: 'anthropic',
    name: 'Claude',
    vendor: 'Anthropic',
    modelLabel: 'Official API ready',
    apiStatus: 'configurable',
    description: 'Long-form synthesis, nuanced editorial writing, and structured reasoning.',
  },
  {
    id: 'openai',
    name: 'GPT',
    vendor: 'OpenAI',
    modelLabel: 'Official API ready',
    apiStatus: 'configurable',
    description: 'Broad general intelligence, technical analysis, and rapid drafting.',
  },
  {
    id: 'xai',
    name: 'Grok',
    vendor: 'xAI',
    modelLabel: 'Official API ready',
    apiStatus: 'configurable',
    description: 'Direct reasoning, technical synthesis, and concise analytical dialogue.',
  },
  {
    id: 'google',
    name: 'Gemini',
    vendor: 'Google',
    modelLabel: 'Official API ready',
    apiStatus: 'configurable',
    description: 'Multimodal comprehension, research synthesis, and extended context.',
  },
  {
    id: 'local',
    name: 'Local Endpoint',
    vendor: 'Custom',
    modelLabel: 'OpenAI-compatible planned',
    apiStatus: 'not_connected',
    description: 'Private on-device or self-hosted model endpoint configured locally.',
  },
];

export const DEFAULT_PROVIDER_ID: ProviderId = 'anthropic';

export function getProviderById(id: ProviderId): AIProvider {
  return AI_PROVIDERS.find((provider) => provider.id === id) ?? AI_PROVIDERS[0];
}
