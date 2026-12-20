import { getProviderById } from './providerRegistry';
import { SAMPLE_LIBRARY } from './sampleResponses';
import type { AIAdapter, AIRequestContext, AssistantResponsePayload } from './types';

export function buildFallbackSampleResponse(context: AIRequestContext): AssistantResponsePayload {
  const provider = getProviderById(context.providerId);
  const trimmed = context.prompt.trim();
  const topicPreview = trimmed.length > 72 ? `${trimmed.slice(0, 72).trimEnd()}…` : trimmed;

  return {
    headline: 'A summary-first preview tailored to the layout of AUDIO.',
    summary: `This demonstration interface does not connect to ${provider.vendor} (${provider.name}) or generate live answers. Once official API adapters are added in a later phase, your inquiry—“${topicPreview}”—will open here as a concise summary with optional depth below.`,
    fullSections: [
      {
        heading: 'How responses will be structured',
        body: 'Every answer leads with a single scannable thesis and brief paragraph so you can stay oriented without wading through walls of generated text. Longer reasoning, references, and extended prose remain tucked calmly underneath until you choose to expand them.',
      },
      {
        heading: 'Provider independence',
        body: `Your current selection is ${provider.vendor} · ${provider.name}. Changing providers switches the active routing configuration in the UI layer; the underlying conversation view stays uniform across every connected API.`,
      },
      {
        heading: 'Local preview scope',
        body: 'External AI APIs, live document analysis, and speech engines remain intentionally disconnected. Messages, settings, and saved answers stay inside your browser session.',
      },
    ],
    audioDurationSeconds: 88,
    note: 'Demonstration data · Sample response',
  };
}

export function matchSamplePayload(context: AIRequestContext): AssistantResponsePayload {
  const normalized = context.prompt.toLowerCase();
  let bestMatch: { score: number; payload: AssistantResponsePayload } | null = null;

  for (const entry of SAMPLE_LIBRARY) {
    let score = 0;
    for (const keyword of entry.keywords) {
      if (normalized.includes(keyword)) {
        score += 1;
      }
    }
    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { score, payload: entry.payload };
    }
  }

  return bestMatch ? bestMatch.payload : buildFallbackSampleResponse(context);
}

export const sampleAdapter: AIAdapter = {
  mode: 'phase1_sample',
  generateResponse(context: AIRequestContext): AssistantResponsePayload {
    return matchSamplePayload(context);
  },
};
