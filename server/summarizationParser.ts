import { estimateReadingDurationSeconds } from './responseParser.ts';
import type { StructuredSummary, SummaryExample, SummaryMode } from './summarizationTypes.ts';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function deduplicateStrings(items: string[], maxItems: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const cleaned = normalizeWhitespace(item);
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) {
      break;
    }
  }
  return result;
}

function cleanStringArray(raw: unknown, maxItems: number, maxChars: number): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.replace(/^[-*•]\s+/, '').trim();
    if (!trimmed) {
      continue;
    }
    items.push(trimmed.slice(0, maxChars));
  }
  return deduplicateStrings(items, maxItems);
}

function cleanExamples(raw: unknown, maxItems: number): SummaryExample[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const examples: SummaryExample[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const labelRaw = (entry as { label?: unknown }).label;
    const contentRaw = (entry as { content?: unknown }).content;
    if (typeof contentRaw !== 'string' || !contentRaw.trim()) {
      continue;
    }
    const label =
      typeof labelRaw === 'string' && labelRaw.trim().length > 0
        ? normalizeWhitespace(labelRaw).slice(0, 80)
        : `Example ${examples.length + 1}`;
    const content = contentRaw.trim().slice(0, 600);
    examples.push({ label, content });
    if (examples.length >= maxItems) {
      break;
    }
  }
  return examples;
}

export function buildSummaryTextForDuration(summary: {
  title: string;
  overview: string;
  importantPoints: string[];
  steps?: string[];
  examples?: SummaryExample[];
  takeaway?: string;
}): string {
  const parts: string[] = [summary.title, summary.overview, ...summary.importantPoints];
  if (summary.steps?.length) {
    parts.push(...summary.steps);
  }
  if (summary.examples?.length) {
    parts.push(...summary.examples.map((ex) => `${ex.label}: ${ex.content}`));
  }
  if (summary.takeaway) {
    parts.push(summary.takeaway);
  }
  return parts.join('. ');
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseModelStructuredSummary(options: {
  rawJson: string;
  mode: SummaryMode;
  originalResponse: string;
  model: string;
  engine?: 'openai' | 'anthropic' | 'xai' | 'google';
}): StructuredSummary | null {
  const engine: 'openai' | 'anthropic' | 'xai' | 'google' = options.engine ?? 'openai';
  const engineLabel =
    engine === 'anthropic'
      ? 'Anthropic'
      : engine === 'xai'
        ? 'xAI'
        : engine === 'google'
          ? 'Google'
          : 'OpenAI';
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonString(options.rawJson));
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  const rawTitle = typeof obj.title === 'string' ? normalizeWhitespace(obj.title) : '';
  const rawOverview = typeof obj.overview === 'string' ? normalizeWhitespace(obj.overview) : '';

  if (!rawTitle || !rawOverview) {
    return null;
  }

  const maxPoints = options.mode === 'detailed' ? 8 : options.mode === 'takeaways' ? 6 : 5;
  const importantPoints = cleanStringArray(obj.importantPoints, maxPoints, 320);

  const steps = cleanStringArray(obj.steps, 8, 320);
  const examples = cleanExamples(obj.examples, 4);

  const rawTakeaway =
    typeof obj.takeaway === 'string' ? normalizeWhitespace(obj.takeaway).slice(0, 300) : '';
  const rawUncertainty =
    typeof obj.uncertaintyNote === 'string'
      ? normalizeWhitespace(obj.uncertaintyNote).slice(0, 300)
      : '';

  // Avoid repeating the exact overview as the takeaway.
  const takeaway =
    rawTakeaway && rawTakeaway.toLowerCase() !== rawOverview.toLowerCase()
      ? rawTakeaway
      : undefined;

  const sourceWordCount = countWords(options.originalResponse);
  const summaryText = buildSummaryTextForDuration({
    title: rawTitle,
    overview: rawOverview,
    importantPoints,
    steps: steps.length > 0 ? steps : undefined,
    examples: examples.length > 0 ? examples : undefined,
    takeaway,
  });

  const modeLabel: Record<SummaryMode, string> = {
    short: 'Short summary',
    detailed: 'Detailed summary',
    simplify: 'Simplified',
    examples: 'Examples',
    takeaways: 'Key takeaways',
  };

  return {
    mode: options.mode,
    title: rawTitle.slice(0, 120),
    overview: rawOverview.slice(0, 420),
    importantPoints,
    ...(steps.length > 0 ? { steps } : {}),
    ...(examples.length > 0 ? { examples } : {}),
    ...(takeaway ? { takeaway } : {}),
    ...(rawUncertainty ? { uncertaintyNote: rawUncertainty } : {}),
    engine,
    model: options.model,
    generatedAt: new Date().toISOString(),
    estimatedDurationSeconds: estimateReadingDurationSeconds(summaryText),
    sourceWordCount,
    note: `${modeLabel[options.mode]} · ${engineLabel} · ${options.model}`,
  };
}
