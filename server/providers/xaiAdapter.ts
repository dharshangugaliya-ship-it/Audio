import OpenAI from 'openai';
import { normalizeProviderError } from '../providerErrors.ts';
import { getConfiguredProviderModel } from '../providerStore.ts';
import { buildLiveResponsePayload } from '../responseParser.ts';
import type {
  IncomingChatMessage,
  LiveResponsePayload,
  NormalizedError,
  ProviderServerAdapter,
} from '../types.ts';

export const XAI_API_BASE_URL = 'https://api.x.ai/v1';

const AUDIO_SYSTEM_PROMPT =
  'You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.';

function createClient(apiKey: string): OpenAI {
  // Reuse the official OpenAI SDK against xAI's documented OpenAI-compatible endpoint.
  return new OpenAI({
    apiKey,
    baseURL: XAI_API_BASE_URL,
    timeout: 30_000,
    maxRetries: 1,
  });
}

export const xaiServerAdapter: ProviderServerAdapter = {
  id: 'xai',
  displayName: 'Grok',
  vendor: 'xAI',

  initialize(): void {
    // xAI API clients are instantiated per request using isolated active credentials.
  },

  getModel(): string {
    return getConfiguredProviderModel('xai');
  },

  async validateApiKey(apiKey: string): Promise<void> {
    const client = createClient(apiKey);
    // Lightweight authenticated request to validate the credential with zero token cost.
    await client.models.list();
  },

  async generateResponse(options: {
    apiKey: string;
    model: string;
    messages: IncomingChatMessage[];
  }): Promise<LiveResponsePayload> {
    const client = createClient(options.apiKey);

    const completion = await client.chat.completions.create({
      model: options.model,
      messages: [
        { role: 'system', content: AUDIO_SYSTEM_PROMPT },
        ...options.messages.map((msg) => ({
          role: msg.role,
          content: msg.content,
        })),
      ],
    });

    const content = completion.choices[0]?.message?.content?.trim() ?? '';
    if (!content) {
      const emptyError = new Error('Empty Grok completion content');
      (emptyError as Error & { code?: string }).code = 'empty_response';
      throw emptyError;
    }

    return buildLiveResponsePayload({
      id: completion.id || `xai-${Date.now()}`,
      model: completion.model || options.model,
      rawText: content,
      origin: 'xai',
      vendorLabel: 'xAI',
    });
  },

  normalizeError(error: unknown): NormalizedError {
    return normalizeProviderError('xAI', error);
  },
};
