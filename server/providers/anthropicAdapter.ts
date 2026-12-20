import Anthropic from '@anthropic-ai/sdk';
import { normalizeProviderError } from '../providerErrors.ts';
import { getConfiguredProviderModel } from '../providerStore.ts';
import { buildLiveResponsePayload } from '../responseParser.ts';
import type {
  IncomingChatMessage,
  LiveResponsePayload,
  NormalizedError,
  ProviderServerAdapter,
} from '../types.ts';

const AUDIO_SYSTEM_PROMPT =
  'You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.';

function createClient(apiKey: string): Anthropic {
  return new Anthropic({
    apiKey,
    timeout: 30_000,
    maxRetries: 1,
  });
}

function normalizeAnthropicTurns(messages: IncomingChatMessage[]): Anthropic.MessageParam[] {
  // Anthropic Messages API requires strict alternating user/assistant turns starting with 'user'.
  const normalized: Anthropic.MessageParam[] = [];
  for (const msg of messages) {
    const trimmed = msg.content.trim();
    if (!trimmed) {
      continue;
    }
    if (normalized.length === 0 && msg.role !== 'user') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${String(prev.content)}\n\n${trimmed}`;
    } else {
      normalized.push({ role: msg.role, content: trimmed });
    }
  }
  return normalized;
}

export const anthropicServerAdapter: ProviderServerAdapter = {
  id: 'anthropic',
  displayName: 'Claude',
  vendor: 'Anthropic',

  initialize(): void {
    // Anthropic SDK clients are instantiated per request using isolated active credentials.
  },

  getModel(): string {
    return getConfiguredProviderModel('anthropic');
  },

  async validateApiKey(apiKey: string): Promise<void> {
    const client = createClient(apiKey);
    // Lightweight authenticated request to validate the credential with zero token cost.
    await client.models.list({ limit: 1 });
  },

  async generateResponse(options: {
    apiKey: string;
    model: string;
    messages: IncomingChatMessage[];
  }): Promise<LiveResponsePayload> {
    const client = createClient(options.apiKey);
    const turns = normalizeAnthropicTurns(options.messages);
    if (turns.length === 0 || turns[turns.length - 1].role !== 'user') {
      const badReq = new Error('Invalid conversation turn ordering');
      (badReq as Error & { status?: number }).status = 400;
      throw badReq;
    }

    const message = await client.messages.create({
      model: options.model,
      max_tokens: 2048,
      system: AUDIO_SYSTEM_PROMPT,
      messages: turns,
    });

    const textParts: string[] = [];
    for (const block of message.content) {
      if (block.type === 'text' && block.text) {
        textParts.push(block.text);
      }
    }
    const content = textParts.join('\n\n').trim();
    if (!content) {
      const emptyError = new Error('Empty Claude response content');
      (emptyError as Error & { code?: string }).code = 'empty_response';
      throw emptyError;
    }

    return buildLiveResponsePayload({
      id: message.id || `anthropic-${Date.now()}`,
      model: message.model || options.model,
      rawText: content,
      origin: 'anthropic',
      vendorLabel: 'Anthropic',
    });
  },

  normalizeError(error: unknown): NormalizedError {
    return normalizeProviderError('Anthropic', error);
  },
};
