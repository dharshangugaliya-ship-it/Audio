import { getActiveSummary, getOriginalResponseText } from '../../lib/summaryUtils';
import type { ChatMessage } from '../ai';
import type { StructuredSummary } from '../summarization';
import type { PlaybackSpeed } from '../../types/audio';
import type { SpeechReadingMode } from './types';

const SPEED_NUMERIC_MAP: Record<PlaybackSpeed, number> = {
  '0.75×': 0.75,
  '1.0×': 1,
  '1.25×': 1.25,
  '1.5×': 1.5,
  '2.0×': 2,
};

/** Average comfortable English speech rate in words per minute at 1.0x. */
const BASE_WORDS_PER_MINUTE = 158;

export function parsePlaybackSpeed(speed: PlaybackSpeed): number {
  return SPEED_NUMERIC_MAP[speed] ?? 1;
}

export function estimateSpeechDurationSeconds(
  text: string,
  speed: PlaybackSpeed = '1.0×'
): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) {
    return 0;
  }
  const rate = parsePlaybackSpeed(speed);
  const seconds = Math.round((words / (BASE_WORDS_PER_MINUTE * rate)) * 60);
  return Math.max(2, seconds);
}

/**
 * Strips visual markdown ornament while preserving numbers, formulas,
 * technical terms, units, and meaningful punctuation as accurately as possible.
 */
export function prepareTextForSpeech(raw: string): string {
  if (!raw || !raw.trim()) {
    return '';
  }

  let text = raw.replace(/\r\n/g, '\n');

  // Remove fenced code block delimiters while keeping the code/formula content intact.
  text = text.replace(/```[a-zA-Z0-9_-]*\n?/g, '\n');

  // Convert markdown heading markers into clean sentence boundaries.
  text = text.replace(/^\s{0,3}#{1,6}\s+(.+?)\s*$/gm, (_, heading: string) => {
    const clean = heading.trim();
    return /[.!?:;]$/.test(clean) ? clean : `${clean}.`;
  });

  // Remove unordered bullet symbols while keeping ordered list numbers intact.
  text = text.replace(/^\s*[-*•]\s+/gm, '');

  // Unwrap inline markdown emphasis/code delimiters without mangling multiplication operators (*).
  text = text.replace(/\*\*((?:(?!\*\*).)+?)\*\*/g, '$1');
  text = text.replace(/__((?:(?!__).)+?)__/g, '$1');
  text = text.replace(
    /(^|[\s(])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=[\s.,;:!?)])/g,
    '$1$2'
  );
  text = text.replace(/`([^`\n]+)`/g, '$1');

  // Render markdown links as their label text while keeping bare URLs intact.
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');

  // Translate a narrow set of mathematical/relation symbols that TTS engines often drop silently.
  text = text
    .replace(/\s*≥\s*/g, ' greater than or equal to ')
    .replace(/\s*≤\s*/g, ' less than or equal to ')
    .replace(/\s*≠\s*/g, ' not equal to ')
    .replace(/\s*≈\s*/g, ' approximately ')
    .replace(/\s*±\s*/g, ' plus or minus ')
    .replace(/\s*→\s*/g, ' leads to ')
    .replace(/\s*÷\s*/g, ' divided by ')
    .replace(/(\d|\)|\w)\s+×\s+(?=\d|\(|\w)/g, '$1 times ')
    .replace(/(\d)\s*°\s*C\b/g, '$1 degrees Celsius')
    .replace(/(\d)\s*°\s*F\b/g, '$1 degrees Fahrenheit');

  // Preserve sentence breaks across paragraphs.
  text = text
    .split(/\n{2,}/)
    .map((paragraph) => {
      const joined = paragraph.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
      if (!joined) {
        return '';
      }
      return /[.!?:;]$/.test(joined) ? joined : `${joined}.`;
    })
    .filter(Boolean)
    .join(' ');

  return text.replace(/\s{2,}/g, ' ').trim();
}

function ensureSentenceEnd(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  return /[.!?:;]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Formats a structured summary into natural spoken text that preserves
 * numbers, formulas, technical terms, and logical pacing.
 */
export function buildSummarySpeechText(summary: StructuredSummary): string {
  const parts: string[] = [];

  if (summary.title?.trim()) {
    parts.push(ensureSentenceEnd(prepareTextForSpeech(summary.title)));
  }

  if (summary.overview?.trim()) {
    parts.push(ensureSentenceEnd(prepareTextForSpeech(summary.overview)));
  }

  if (summary.importantPoints.length > 0) {
    parts.push('Important points.');
    for (const point of summary.importantPoints) {
      const cleaned = prepareTextForSpeech(point);
      if (cleaned) {
        parts.push(ensureSentenceEnd(cleaned));
      }
    }
  }

  if (summary.steps && summary.steps.length > 0) {
    parts.push('Step by step.');
    summary.steps.forEach((step, idx) => {
      const cleaned = prepareTextForSpeech(step);
      if (cleaned) {
        parts.push(`Step ${idx + 1}. ${ensureSentenceEnd(cleaned)}`);
      }
    });
  }

  if (summary.examples && summary.examples.length > 0) {
    parts.push('Examples.');
    for (const example of summary.examples) {
      const label = prepareTextForSpeech(example.label).replace(/[.!?:;]+$/, '');
      const content = prepareTextForSpeech(example.content);
      if (content) {
        parts.push(label ? `${label}: ${ensureSentenceEnd(content)}` : ensureSentenceEnd(content));
      }
    }
  }

  if (summary.takeaway?.trim()) {
    parts.push(`Takeaway. ${ensureSentenceEnd(prepareTextForSpeech(summary.takeaway))}`);
  }

  if (summary.uncertaintyNote?.trim()) {
    parts.push(`Note on uncertainty. ${ensureSentenceEnd(prepareTextForSpeech(summary.uncertaintyNote))}`);
  }

  return parts.join(' ').replace(/\s{2,}/g, ' ').trim();
}

export function buildMessageSpeechText(
  message: ChatMessage,
  mode: SpeechReadingMode
): string {
  const response = message.response;
  if (!response) {
    return prepareTextForSpeech(message.text);
  }

  if (mode === 'full') {
    const full = getOriginalResponseText(response);
    return prepareTextForSpeech(full || response.summary || response.headline);
  }

  const activeSummary = getActiveSummary(response);
  if (activeSummary) {
    return buildSummarySpeechText(activeSummary);
  }

  const fallbackParts: string[] = [];
  if (response.headline?.trim()) {
    fallbackParts.push(ensureSentenceEnd(prepareTextForSpeech(response.headline)));
  }
  if (
    response.summary?.trim() &&
    response.summary.trim() !== response.headline?.trim()
  ) {
    fallbackParts.push(ensureSentenceEnd(prepareTextForSpeech(response.summary)));
  }
  return fallbackParts.join(' ').trim();
}

/**
 * Splits long text on sentence boundaries so browser Web Speech synthesis
 * engines do not silently stall or truncate lengthy passages.
 */
export function splitTextIntoSpeechChunks(
  text: string,
  maxLength: number = 220
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return [];
  }
  if (normalized.length <= maxLength) {
    return [normalized];
  }

  const sentences = normalized.match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [normalized];
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) {
      continue;
    }

    if (!current) {
      if (sentence.length <= maxLength) {
        current = sentence;
      } else {
        chunks.push(...splitOversizedSegment(sentence, maxLength));
      }
      continue;
    }

    if (current.length + 1 + sentence.length <= maxLength) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      if (sentence.length <= maxLength) {
        current = sentence;
      } else {
        chunks.push(...splitOversizedSegment(sentence, maxLength));
        current = '';
      }
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function splitOversizedSegment(segment: string, maxLength: number): string[] {
  const clauses = segment.split(/(?<=,)\s+/);
  const parts: string[] = [];
  let buffer = '';

  for (const clause of clauses) {
    if (!buffer) {
      if (clause.length <= maxLength) {
        buffer = clause;
      } else {
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if (!wordBuf) {
            wordBuf = word;
          } else if (wordBuf.length + 1 + word.length <= maxLength) {
            wordBuf = `${wordBuf} ${word}`;
          } else {
            parts.push(wordBuf);
            wordBuf = word;
          }
        }
        if (wordBuf) {
          buffer = wordBuf;
        }
      }
      continue;
    }

    if (buffer.length + 1 + clause.length <= maxLength) {
      buffer = `${buffer} ${clause}`;
    } else {
      parts.push(buffer);
      buffer = clause.length <= maxLength ? clause : '';
      if (clause.length > maxLength) {
        parts.push(...splitOversizedSegment(clause, maxLength));
      }
    }
  }

  if (buffer) {
    parts.push(buffer);
  }
  return parts;
}
