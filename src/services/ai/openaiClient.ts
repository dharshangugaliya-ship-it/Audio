import {
  ProviderClientError,
  fetchProviderStatus,
  removeProviderKey,
  saveAndValidateProviderKey,
  sendProviderConversation,
} from './providerClient';
import type { AssistantResponsePayload, ConversationTurnInput, ProviderStatusDTO } from './types';

export { ProviderClientError as OpenAIClientError };

export function fetchOpenAIStatus(): Promise<ProviderStatusDTO> {
  return fetchProviderStatus('openai');
}

export function saveAndValidateOpenAIKey(apiKey: string): Promise<ProviderStatusDTO> {
  return saveAndValidateProviderKey('openai', apiKey);
}

export function removeOpenAIKey(): Promise<ProviderStatusDTO> {
  return removeProviderKey('openai');
}

export function sendOpenAIConversation(
  messages: ConversationTurnInput[]
): Promise<AssistantResponsePayload> {
  return sendProviderConversation('openai', messages);
}
