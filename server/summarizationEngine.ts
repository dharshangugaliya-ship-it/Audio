import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import OpenAI from 'openai';
import { generateLocalStructuredSummary } from './localSummarizer.ts';
import { XAI_API_BASE_URL } from './providers/xaiAdapter.ts';
import { getActiveProviderKey, getConfiguredProviderModel } from './providerStore.ts';
import { countWords, parseModelStructuredSummary } from './summarizationParser.ts';
import type {
  StructuredSummary,
  SummarizeInput,
  SummaryEngineId,
  SummaryMode,
} from './summarizationTypes.ts';
import type { ServerProviderId } from './types.ts';

const SHORT_RESPONSE_WORD_THRESHOLD = 45;
const MAX_CACHE_ENTRIES = 128;

const MODE_INSTRUCTIONS: Record<SummaryMode, string> = {
  short:
    'Produce a crisp, listenable short summary. Include a concise title, one-sentence overview, 2–4 importantPoints (omit if answer is tiny), steps only if clearly procedural, examples only if explicitly present, and an optional single-sentence takeaway.',
  detailed:
    'Produce a comprehensive structured summary covering every major point, formula, constraint, and section of the original response. Include up to 8 importantPoints, steps if procedural/derivation-based, examples if present in the source, and a concise takeaway.',
  simplify:
    'Rewrite the explanation in clear, plain, accessible language using shorter sentences without sacrificing factual, mathematical, or technical precision. Preserve formulas and exact numbers verbatim while clarifying surrounding prose.',
  examples:
    'Focus on practical examples, concrete cases, analogies, or worked code/math demonstrations strictly grounded in the original response. NEVER invent external facts or unverified examples; if the source contains no explicit examples, state that plainly in overview and leave examples empty.',
  takeaways:
    'Distill only the essential conclusions, rules, decisions, formulas, and caveats into sharp, memorable bullet points under importantPoints. Keep overview to one crisp sentence and avoid repeating points.',
};

const BASE_SUMMARIZER_SYSTEM_PROMPT = `You are AUDIO's dedicated Intelligent Summarization Engine.
Your sole job is to transform an original AI response into a clear, accurate, listenable JSON summary without losing meaning.

Strict factual rules:
1. NEVER invent facts, numbers, citations, benchmarks, or examples that are absent from the original response.
2. Preserve important formulas, equations, mathematical notation, units, numerical values, code identifiers, and technical terminology verbatim.
3. Preserve uncertainty, caveats, assumptions, or hedged claims in uncertaintyNote (or inline). Do not turn uncertain statements into absolutes.
4. Adapt the structure to the question — omit steps, examples, takeaway, or uncertaintyNote whenever they are not relevant or not supported by the source.
5. Avoid repetition across title, overview, importantPoints, and takeaway.
6. Return ONLY valid JSON matching this exact shape:
{
  "title": "concise editorial title (no trailing period unless needed)",
  "overview": "one clear sentence answering the question",
  "importantPoints": ["key point 1", "key point 2"],
  "steps": ["optional step 1", "optional step 2"],
  "examples": [{"label": "Short label", "content": "example grounded in source"}],
  "takeaway": "optional concise closing insight",
  "uncertaintyNote": "optional caveat/uncertainty preserved from source"
}
Use empty arrays or omit optional keys when not applicable.`;

const summaryCache = new Map<string, StructuredSummary>();

function buildCacheKey(input: {
  question?: string;
  originalResponse: string;
  mode: SummaryMode;
  engine: SummaryEngineId;
  model: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        q: (input.question ?? '').trim(),
        r: input.originalResponse.trim(),
        m: input.mode,
        e: input.engine,
        mod: input.model,
      })
    )
    .digest('hex');
}

function storeInCache(key: string, summary: StructuredSummary): void {
  if (summaryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) {
      summaryCache.delete(oldestKey);
    }
  }
  summaryCache.set(key, summary);
}

function selectSummarizationEngine(input: SummarizeInput, wordCount: number): {
  engine: SummaryEngineId;
  apiKey: string | null;
  model: string;
} {
  if (input.forceEngine === 'local' || input.responseOrigin === 'sample') {
    return { engine: 'local', apiKey: null, model: 'local-extractive' };
  }

  if (
    input.forceEngine !== 'openai' &&
    input.forceEngine !== 'anthropic' &&
    input.forceEngine !== 'xai' &&
    input.forceEngine !== 'google' &&
    input.mode === 'short' &&
    wordCount <= SHORT_RESPONSE_WORD_THRESHOLD
  ) {
    return { engine: 'local', apiKey: null, model: 'local-extractive' };
  }

  const candidateOrder: ServerProviderId[] =
    input.forceEngine === 'anthropic'
      ? ['anthropic']
      : input.forceEngine === 'openai'
        ? ['openai']
        : input.forceEngine === 'xai'
          ? ['xai']
          : input.forceEngine === 'google'
            ? ['google']
            : input.responseOrigin === 'anthropic'
              ? ['anthropic', 'google', 'openai', 'xai']
              : input.responseOrigin === 'xai'
                ? ['xai', 'google', 'openai', 'anthropic']
                : input.responseOrigin === 'google'
                  ? ['google', 'openai', 'anthropic', 'xai']
                  : ['openai', 'google', 'anthropic', 'xai'];

  for (const candidate of candidateOrder) {
    const active = getActiveProviderKey(candidate);
    if (active.apiKey) {
      return {
        engine: candidate,
        apiKey: active.apiKey,
        model: getConfiguredProviderModel(candidate),
      };
    }
  }

  return { engine: 'local', apiKey: null, model: 'local-extractive' };
}

async function runModelSummarization(options: {
  engine: ServerProviderId;
  apiKey: string;
  model: string;
  userPrompt: string;
}): Promise<{ rawJson: string; resolvedModel: string }> {
  if (options.engine === 'anthropic') {
    const client = new Anthropic({
      apiKey: options.apiKey,
      timeout: 30_000,
      maxRetries: 1,
    });
    const response = await client.messages.create({
      model: options.model,
      max_tokens: 1500,
      system: BASE_SUMMARIZER_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: options.userPrompt }],
    });
    const textParts: string[] = [];
    for (const block of response.content) {
      if (block.type === 'text' && block.text) {
        textParts.push(block.text);
      }
    }
    return {
      rawJson: textParts.join('\n').trim(),
      resolvedModel: response.model || options.model,
    };
  }

  if (options.engine === 'google') {
    const client = new GoogleGenAI({
      apiKey: options.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const interaction = await client.interactions.create({
      model: options.model,
      input: options.userPrompt,
      system_instruction: BASE_SUMMARIZER_SYSTEM_PROMPT,
      response_format: { type: 'text', mime_type: 'application/json' },
      store: false,
    });
    return {
      rawJson: interaction.output_text?.trim() ?? '',
      resolvedModel: options.model,
    };
  }

  const client = new OpenAI({
    apiKey: options.apiKey,
    ...(options.engine === 'xai' ? { baseURL: XAI_API_BASE_URL } : {}),
    timeout: 30_000,
    maxRetries: 1,
  });

  const completion = await client.chat.completions.create({
    model: options.model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: BASE_SUMMARIZER_SYSTEM_PROMPT },
      { role: 'user', content: options.userPrompt },
    ],
  });

  return {
    rawJson: completion.choices[0]?.message?.content?.trim() ?? '',
    resolvedModel: completion.model || options.model,
  };
}

export async function summarizeResponse(input: SummarizeInput): Promise<StructuredSummary> {
  const original = input.originalResponse.trim();
  const wordCount = countWords(original);
  const selected = selectSummarizationEngine(input, wordCount);

  const cacheKey = buildCacheKey({
    question: input.question,
    originalResponse: original,
    mode: input.mode,
    engine: selected.engine,
    model: selected.model,
  });

  const cached = summaryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (selected.engine === 'local' || !selected.apiKey) {
    const localSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: input.responseOrigin,
    });
    storeInCache(cacheKey, localSummary);
    return localSummary;
  }

  const userPromptParts: string[] = [
    `Summary mode: ${input.mode}`,
    `Mode instructions: ${MODE_INSTRUCTIONS[input.mode]}`,
  ];
  if (input.question && input.question.trim()) {
    userPromptParts.push(`User question:\n${input.question.trim().slice(0, 2000)}`);
  }
  userPromptParts.push(
    `Original response (source of truth — preserve verbatim facts, formulas, numbers, and uncertainty):\n${original}`
  );

  const { rawJson, resolvedModel } = await runModelSummarization({
    engine: selected.engine,
    apiKey: selected.apiKey,
    model: selected.model,
    userPrompt: userPromptParts.join('\n\n'),
  });

  if (!rawJson) {
    const emptyError = new Error('Empty summarization output');
    (emptyError as Error & { code?: string }).code = 'empty_response';
    throw emptyError;
  }

  const parsed = parseModelStructuredSummary({
    rawJson,
    mode: input.mode,
    originalResponse: original,
    model: resolvedModel,
    engine: selected.engine,
  });

  if (!parsed) {
    const fallbackSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: input.responseOrigin,
    });
    storeInCache(cacheKey, fallbackSummary);
    return fallbackSummary;
  }

  storeInCache(cacheKey, parsed);
  return parsed;
}
