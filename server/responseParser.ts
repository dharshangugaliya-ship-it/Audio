import type { LiveResponsePayload, ServerProviderId } from './types.ts';

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
}

function extractFirstSentence(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const match = normalized.match(/^(.{12,180}?[.!?])(?:\s|$)/);
  if (match) {
    return match[1].trim();
  }
  if (normalized.length <= 140) {
    return normalized;
  }
  return `${normalized.slice(0, 140).trimEnd()}…`;
}

function cleanHeadingPrefix(line: string): string {
  return line.replace(/^#{1,4}\s+/, '').replace(/^\*\*|\*\*$/g, '').trim();
}

export function estimateReadingDurationSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Approximate calm spoken reading pace (~150 words/min = 2.5 words/sec).
  return Math.max(12, Math.round(words / 2.5));
}

/**
 * Preserves the exact original complete AI response (`rawText`) verbatim for
 * any connected live provider while deriving a clean summary-first preview.
 */
export function buildLiveResponsePayload(options: {
  id: string;
  model: string;
  rawText: string;
  origin?: ServerProviderId;
  vendorLabel?: string;
}): LiveResponsePayload {
  const origin: ServerProviderId = options.origin ?? 'openai';
  const vendorLabel =
    options.vendorLabel ??
    (origin === 'anthropic'
      ? 'Anthropic'
      : origin === 'xai'
        ? 'xAI'
        : origin === 'google'
          ? 'Google'
          : 'OpenAI');
  const original = options.rawText.trim();
  const paragraphs = splitParagraphs(original);

  const firstBlock = paragraphs[0] ?? original;
  const cleanedFirstBlock = cleanHeadingPrefix(firstBlock);

  const headline = extractFirstSentence(cleanedFirstBlock);

  let summary: string;
  if (paragraphs.length > 1) {
    const openingIsHeadingOnly =
      firstBlock.startsWith('#') ||
      (cleanedFirstBlock.length < 70 && !/[.!?]$/.test(cleanedFirstBlock));
    if (openingIsHeadingOnly && paragraphs[1]) {
      summary = paragraphs[1].replace(/\s+/g, ' ').trim();
    } else if (cleanedFirstBlock.length > headline.length + 18) {
      summary = cleanedFirstBlock;
    } else {
      summary = [cleanedFirstBlock, paragraphs[1]].join(' ').replace(/\s+/g, ' ').trim();
    }
  } else {
    summary = original;
  }

  // Keep summary compact while preserving the complete original response inside rawText & fullSections.
  if (summary.length > 360) {
    summary = `${summary.slice(0, 360).trimEnd()}…`;
  }

  const fullSections: { heading?: string; body: string }[] = [];
  for (let i = 0; i < paragraphs.length; i += 1) {
    const block = paragraphs[i];
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length >= 2 && (/^#{1,4}\s+/.test(lines[0]) || /^\*\*[^*]+\*\*$/.test(lines[0]))) {
      fullSections.push({
        heading: cleanHeadingPrefix(lines[0]),
        body: lines.slice(1).join('\n'),
      });
    } else if (lines.length === 1 && /^#{1,4}\s+/.test(lines[0]) && i + 1 < paragraphs.length) {
      fullSections.push({
        heading: cleanHeadingPrefix(lines[0]),
        body: paragraphs[i + 1],
      });
      i += 1;
    } else {
      fullSections.push({ body: block });
    }
  }

  return {
    id: options.id,
    model: options.model,
    rawText: original,
    headline,
    summary,
    fullSections: fullSections.length > 0 ? fullSections : [{ body: original }],
    audioDurationSeconds: estimateReadingDurationSeconds(original),
    note: `${vendorLabel} · ${options.model} · Live response`,
    origin,
  };
}
