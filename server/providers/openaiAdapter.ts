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

const AUDIO_SYSTEM_PROMPT =
  'You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.';

function createClient(apiKey: string): OpenAI {
  return new OpenAI({
    apiKey,
    timeout: 30_000,
    maxRetries: 1,
  });
}

export const openaiServerAdapter: ProviderServerAdapter = {
  id: 'openai',
  displayName: 'GPT',
  vendor: 'OpenAI',

  initialize(): void {
    // OpenAI SDK clients are instantiated per request using isolated active credentials.
  },

  getModel(): string {
    return getConfiguredProviderModel('openai');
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
      const emptyError = new Error('Empty completion content');
      (emptyError as Error & { code?: string }).code = 'empty_response';
      throw emptyError;
    }

    return buildLiveResponsePayload({
      id: completion.id || `openai-${Date.now()}`,
      model: completion.model || options.model,
      rawText: content,
      origin: 'openai',
      vendorLabel: 'OpenAI',
    });
  },

  normalizeError(error: unknown): NormalizedError {
    return normalizeProviderError('OpenAI', error);
  },
};
