import crypto from 'crypto';
import OpenAI from 'openai';
import { generateLocalStructuredSummary } from './localSummarizer.ts';
import { getActiveOpenAIKey, getConfiguredOpenAIModel } from './providerStore.ts';
import { countWords, parseModelStructuredSummary } from './summarizationParser.ts';
import type { StructuredSummary, SummarizeInput, SummaryMode } from './summarizationTypes.ts';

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
  engine: 'openai' | 'local';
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

export async function summarizeResponse(input: SummarizeInput): Promise<StructuredSummary> {
  const original = input.originalResponse.trim();
  const wordCount = countWords(original);
  const { apiKey } = getActiveOpenAIKey();
  const model = getConfiguredOpenAIModel();

  const shouldUseLocal =
    input.forceEngine === 'local' ||
    input.responseOrigin === 'sample' ||
    !apiKey ||
    (input.forceEngine !== 'openai' && input.mode === 'short' && wordCount <= SHORT_RESPONSE_WORD_THRESHOLD);

  const selectedEngine: 'openai' | 'local' = shouldUseLocal ? 'local' : 'openai';
  const cacheKey = buildCacheKey({
    question: input.question,
    originalResponse: original,
    mode: input.mode,
    engine: selectedEngine,
    model: selectedEngine === 'openai' ? model : 'local-extractive',
  });

  const cached = summaryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (selectedEngine === 'local') {
    const localSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: input.responseOrigin,
    });
    storeInCache(cacheKey, localSummary);
    return localSummary;
  }

  const client = new OpenAI({
    apiKey: apiKey!,
    timeout: 30_000,
    maxRetries: 1,
  });

  const userPromptParts: string[] = [
    `Summary mode: ${input.mode}`,
    `Mode instructions: ${MODE_INSTRUCTIONS[input.mode]}`,
  ];
  if (input.question && input.question.trim()) {
    userPromptParts.push(`User question:\n${input.question.trim().slice(0, 2000)}`);
  }
  userPromptParts.push(`Original response (source of truth — preserve verbatim facts, formulas, numbers, and uncertainty):\n${original}`);

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: BASE_SUMMARIZER_SYSTEM_PROMPT },
      { role: 'user', content: userPromptParts.join('\n\n') },
    ],
  });

  const rawJson = completion.choices[0]?.message?.content?.trim() ?? '';
  if (!rawJson) {
    const emptyError = new Error('Empty summarization output');
    (emptyError as Error & { code?: string }).code = 'empty_response';
    throw emptyError;
  }

  const parsed = parseModelStructuredSummary({
    rawJson,
    mode: input.mode,
    originalResponse: original,
    model: completion.model || model,
  });

  if (!parsed) {
    // Graceful structural fallback using exact local extraction if model JSON was malformed.
    const fallbackSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: 'openai',
    });
    storeInCache(cacheKey, fallbackSummary);
    return fallbackSummary;
  }

  storeInCache(cacheKey, parsed);
  return parsed;
}
