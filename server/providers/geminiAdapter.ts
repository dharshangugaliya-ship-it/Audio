import { GoogleGenAI } from '@google/genai';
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

function createClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildGeminiInput(messages: IncomingChatMessage[]) {
  const cleaned = messages
    .map((msg) => ({ role: msg.role, text: msg.content.trim() }))
    .filter((msg) => msg.text.length > 0);

  if (cleaned.length <= 1) {
    return cleaned[0]?.text ?? '';
  }

  return cleaned.map((turn) =>
    turn.role === 'user'
      ? {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: turn.text }],
        }
      : {
          type: 'model_output' as const,
          content: [{ type: 'text' as const, text: turn.text }],
        }
  );
}

export const geminiServerAdapter: ProviderServerAdapter = {
  id: 'google',
  displayName: 'Gemini',
  vendor: 'Google',

  initialize(): void {
    // GoogleGenAI clients are instantiated per request using isolated active credentials.
  },

  getModel(): string {
    return getConfiguredProviderModel('google');
  },

  async validateApiKey(apiKey: string): Promise<void> {
    const client = createClient(apiKey);
    // Lightweight authenticated request to validate the credential with zero token cost.
    const pager = await client.models.list({ config: { pageSize: 1 } });
    // Consume nothing extra; a resolved list confirms key acceptance.
    void pager;
  },

  async generateResponse(options: {
    apiKey: string;
    model: string;
    messages: IncomingChatMessage[];
  }): Promise<LiveResponsePayload> {
    const client = createClient(options.apiKey);
    const input = buildGeminiInput(options.messages);

    const interaction = await client.interactions.create({
      model: options.model,
      input,
      system_instruction: AUDIO_SYSTEM_PROMPT,
      store: false,
    });

    const content = interaction.output_text?.trim() ?? '';
    if (!content) {
      const emptyError = new Error('Empty Gemini interaction output');
      (emptyError as Error & { code?: string }).code = 'empty_response';
      throw emptyError;
    }

    return buildLiveResponsePayload({
      id: interaction.id || `google-${Date.now()}`,
      model: options.model,
      rawText: content,
      origin: 'google',
      vendorLabel: 'Google',
    });
  },

  normalizeError(error: unknown): NormalizedError {
    return normalizeProviderError('Google', error);
  },
};
