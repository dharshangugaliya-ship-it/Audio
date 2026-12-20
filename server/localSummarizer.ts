import { estimateReadingDurationSeconds } from './responseParser.ts';
import { buildSummaryTextForDuration, countWords } from './summarizationParser.ts';
import type { StructuredSummary, SummaryExample, SummaryMode } from './summarizationTypes.ts';

const UNCERTAINTY_PATTERN =
  /\b(may|might|could|possibly|likely|unlikely|uncertain|unclear|estimated|approximately|approx\.?|roughly\s+\d|around\s+\d|depends on|not guaranteed|no consensus|appears to|seems to|suggests|potentially|caveat|limitation|risk|trade-?off|unknown|unverified)\b/i;

const EXAMPLE_PATTERN =
  /\b(for example|for instance|e\.g\.|such as|consider|suppose|imagine|say you|in practice|like when|as an illustration)\b/i;

const FORMULA_PATTERN =
  /(\$.+?\$|\\[a-zA-Z]+\{|[=≈≠≤≥∑∫√±×÷→⇒λμσπΔ∇ρε]|O\([^)]+\)|\b[a-zA-Z]\([a-zA-Z0-9,\s]+\)\s*=|\b[a-zA-Z]\^[0-9a-zA-Z(+-]+)/;

const STEP_LINE_PATTERN = /^(?:step\s+\d+[:.)\-]?\s*|\d+[.)]\s+)/i;
const BULLET_LINE_PATTERN = /^(?:[-*•])\s+/;
const HEADING_LINE_PATTERN = /^(?:#{1,4}\s+(.+)|\*\*([^*]{3,80})\*\*)$/;

const MODE_LABELS: Record<SummaryMode, string> = {
  short: 'Short summary',
  detailed: 'Detailed summary',
  simplify: 'Simplified',
  examples: 'Examples',
  takeaways: 'Key takeaways',
};

interface ParsedSection {
  heading?: string;
  body: string;
}

function cleanInlineMarkdown(line: string): string {
  return line
    .replace(/^#{1,4}\s+/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
}

function splitSections(raw: string): ParsedSection[] {
  const blocks = raw
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const sections: ParsedSection[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const firstLineHeading = lines[0]?.match(HEADING_LINE_PATTERN);
    if (firstLineHeading && lines.length >= 2) {
      sections.push({
        heading: (firstLineHeading[1] ?? firstLineHeading[2]).trim(),
        body: lines.slice(1).join('\n'),
      });
    } else if (firstLineHeading && lines.length === 1 && i + 1 < blocks.length) {
      sections.push({
        heading: (firstLineHeading[1] ?? firstLineHeading[2]).trim(),
        body: blocks[i + 1],
      });
      i += 1;
    } else {
      sections.push({ body: block });
    }
  }
  return sections;
}

function splitIntoSentences(text: string): string[] {
  // Keep code blocks, decimal numbers, abbreviations (e.g., i.e., vs.), and formulas intact.
  const withoutCodeFenceMarkers = text
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '\n')
    .replace(/\n```/g, '\n');
  const protectedText = withoutCodeFenceMarkers
    .replace(/\be\.g\./gi, 'e__g__')
    .replace(/\bi\.e\./gi, 'i__e__')
    .replace(/\bvs\./gi, 'vs__')
    .replace(/\bapprox\./gi, 'approx__')
    .replace(/\bDr\./g, 'Dr__')
    .replace(/\betc\./gi, 'etc__')
    .replace(/(\d)\.(\d)/g, '$1__DOT__$2');

  const rawChunks = protectedText
    .split(/\n+/)
    .filter((line) => !HEADING_LINE_PATTERN.test(line.trim()))
    .flatMap((line) =>
      line
        .replace(/^(\s*\d+)\.\s+/, '$1__NUMDOT__ ')
        .split(/(?<=[.!?])\s+(?=[A-Z0-9`$(\[\\])/)
    );

  return rawChunks
    .map((chunk) =>
      chunk
        .replace(/__NUMDOT__/g, '.')
        .replace(/e__g__/g, 'e.g.')
        .replace(/i__e__/g, 'i.e.')
        .replace(/vs__/g, 'vs.')
        .replace(/approx__/g, 'approx.')
        .replace(/Dr__/g, 'Dr.')
        .replace(/etc__/g, 'etc.')
        .replace(/__DOT__/g, '.')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((chunk) => chunk.length > 0 && !/^\d+[.)]?$/.test(chunk));
}

function extractSteps(raw: string): string[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const numbered: string[] = [];
  for (const line of lines) {
    if (STEP_LINE_PATTERN.test(line)) {
      const cleaned = line.replace(STEP_LINE_PATTERN, '').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
      if (cleaned) {
        numbered.push(cleaned);
      }
    }
  }
  if (numbered.length >= 2) {
    return numbered.slice(0, 8);
  }
  return [];
}

function extractBullets(raw: string): string[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const bullets: string[] = [];
  for (const line of lines) {
    if (BULLET_LINE_PATTERN.test(line)) {
      const cleaned = line.replace(BULLET_LINE_PATTERN, '').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
      if (cleaned) {
        bullets.push(cleaned);
      }
    }
  }
  return bullets;
}

function extractExamples(sections: ParsedSection[], raw: string): SummaryExample[] {
  const examples: SummaryExample[] = [];
  const seen = new Set<string>();

  // 1. Capture fenced code blocks or equation demonstration blocks if present.
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let codeMatch: RegExpExecArray | null;
  while ((codeMatch = codeBlockRegex.exec(raw)) !== null && examples.length < 3) {
    const lang = codeMatch[1]?.trim();
    const snippet = codeMatch[2].trim();
    if (snippet && !seen.has(snippet)) {
      seen.add(snippet);
      examples.push({
        label: lang ? `Code example (${lang})` : 'Code example',
        content: snippet.slice(0, 500),
      });
    }
  }

  // 2. Capture sections explicitly titled Example / Worked example / Application.
  for (const section of sections) {
    if (examples.length >= 4) {
      break;
    }
    if (section.heading && /\b(example|worked|illustration|case|application)\b/i.test(section.heading)) {
      const content = cleanInlineMarkdown(section.body).slice(0, 500);
      if (content && !seen.has(content)) {
        seen.add(content);
        examples.push({
          label: section.heading,
          content,
        });
      }
    }
  }

  // 3. Capture sentences with explicit example markers ("for example", "e.g.", "consider", etc.).
  const sentences = splitIntoSentences(raw);
  for (const sentence of sentences) {
    if (examples.length >= 4) {
      break;
    }
    if (sentence.length < 24 || sentence.length > 360) {
      continue;
    }
    if (EXAMPLE_PATTERN.test(sentence)) {
      const cleaned = cleanInlineMarkdown(sentence);
      if (!seen.has(cleaned) && !examples.some((ex) => ex.content.includes(cleaned.slice(0, 36)))) {
        seen.add(cleaned);
        examples.push({
          label: FORMULA_PATTERN.test(cleaned) ? 'Applied formula' : 'From the response',
          content: cleaned,
        });
      }
    }
  }

  return examples;
}

function extractUncertaintyNote(sentences: string[]): string | undefined {
  const candidates = sentences.filter(
    (s) => s.length >= 20 && s.length <= 280 && UNCERTAINTY_PATTERN.test(s)
  );
  if (candidates.length === 0) {
    return undefined;
  }
  // Prefer sentences with strongest uncertainty phrasing.
  const priority = candidates.find((s) =>
    /\b(uncertain|unclear|no consensus|not guaranteed|unknown|unverified|caveat|limitation|risk|depends on|may|might)\b/i.test(
      s
    )
  );
  return cleanInlineMarkdown(priority ?? candidates[0]);
}

function trimToWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > 18 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[\s,;:—–-]+$/, '').replace(/\s+(?:by|of|in|to|for|and|the|with|from|a|an|or|on|at)$/i, '')}…`;
}

function deriveTitle(question: string | undefined, sections: ParsedSection[], overview: string): string {
  const firstHeading = sections[0]?.heading;
  if (firstHeading && firstHeading.length >= 6 && firstHeading.length <= 96) {
    return cleanInlineMarkdown(firstHeading);
  }
  if (overview.length <= 84 && overview.length >= 10) {
    return overview;
  }
  if (question && question.trim().length > 0) {
    const q = question.trim().replace(/\?+$/, '');
    if (q.length <= 78) {
      return q;
    }
    return trimToWordBoundary(q, 76);
  }
  return trimToWordBoundary(overview, 74);
}

function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function scoreSentence(sentence: string, index: number, total: number): number {
  let score = 0;
  if (index === 0) score += 2.5;
  if (index === total - 1 && total > 2) score += 1.2;
  if (FORMULA_PATTERN.test(sentence)) score += 3.0;
  if (/\d/.test(sentence)) score += 1.1;
  if (/`[^`]+`/.test(sentence)) score += 1.2;
  if (sentence.length >= 40 && sentence.length <= 210) score += 1.0;
  if (/\b(therefore|in short|key|critical|always|never|must|result|means|because)\b/i.test(sentence)) {
    score += 1.0;
  }
  return score;
}

function simplifySentence(sentence: string): string {
  // Pure extractive shortening: strip parenthetical asides only if safe, keep formulas/numbers intact.
  if (FORMULA_PATTERN.test(sentence) || sentence.length <= 130) {
    return sentence;
  }
  const cleaned = sentence.replace(/\s+\((?!e\.g\.|i\.e\.)[^)]{12,60}\)/g, '').trim();
  return cleaned.length >= 25 ? cleaned : sentence;
}

/**
 * Deterministic, zero-API extractive summarization engine.
 * Never invents facts outside `originalResponse`, preserves exact formulas,
 * numbers, code identifiers, and uncertainty markers, and adapts structure
 * to the shape of the answer.
 */
export function generateLocalStructuredSummary(options: {
  question?: string;
  originalResponse: string;
  mode: SummaryMode;
  responseOrigin?: 'openai' | 'anthropic' | 'xai' | 'google' | 'sample';
}): StructuredSummary {
  const original = options.originalResponse.trim();
  const sourceWordCount = countWords(original);
  const sections = splitSections(original);
  const sentences = splitIntoSentences(original);
  const steps = extractSteps(original);
  const bullets = extractBullets(original);
  const examples = extractExamples(sections, original);
  const uncertaintyNote = extractUncertaintyNote(sentences);

  const isVeryShort = sourceWordCount <= 48 && sentences.length <= 2 && steps.length === 0;

  // Preserve exact opening sentence or section thesis as overview without padding.
  const firstSentence =
    sentences[0] && !HEADING_LINE_PATTERN.test(sentences[0])
      ? cleanInlineMarkdown(sentences[0])
      : cleanInlineMarkdown(sections[0]?.body ?? original);

  let overview = firstSentence;
  if (options.mode === 'simplify') {
    overview = simplifySentence(firstSentence);
  } else if (options.mode === 'examples' && examples.length === 0) {
    overview = `The original response does not contain explicit examples. Core statement: ${firstSentence}`;
  } else if (options.mode === 'detailed' && sentences.length > 1 && sourceWordCount > 60) {
    overview = firstSentence;
  }

  let title = deriveTitle(options.question, sections, firstSentence);
  if (
    normalizeKey(title) === normalizeKey(overview) &&
    options.question &&
    options.question.trim().length > 0
  ) {
    const cleanQ = options.question.trim().replace(/\?+$/, '');
    title = cleanQ.length <= 72 ? cleanQ : `${cleanQ.slice(0, 72).trimEnd()}…`;
  }

  const usedKeys = new Set<string>([normalizeKey(overview)]);
  const usedSubstrings: string[] = [normalizeKey(overview)];

  const isDuplicateOfExisting = (candidate: string): boolean => {
    const key = normalizeKey(candidate);
    if (!key) return true;
    if (usedKeys.has(key)) return true;
    // Also detect "Heading: Sentence" vs "Sentence" overlap.
    for (const existing of usedSubstrings) {
      if (existing.length >= 24 && key.includes(existing)) return true;
      if (key.length >= 24 && existing.includes(key)) return true;
    }
    return false;
  };

  const markUsed = (text: string) => {
    const key = normalizeKey(text);
    if (!key) return;
    usedKeys.add(key);
    usedSubstrings.push(key);
  };

  const pushUnique = (target: string[], candidate: string, max: number) => {
    const cleaned = cleanInlineMarkdown(candidate);
    if (!cleaned || cleaned.length < 10) return;
    if (isDuplicateOfExisting(cleaned)) return;
    if (target.length >= max) return;
    markUsed(cleaned);
    target.push(cleaned);
  };

  const includeSteps =
    steps.length >= 2 && (options.mode === 'detailed' || options.mode === 'short' || options.mode === 'simplify');

  const includeExamples =
    examples.length > 0 &&
    (options.mode === 'examples' || options.mode === 'detailed' || options.mode === 'simplify');

  // Mark extracted steps & examples as used BEFORE selecting importantPoints so they are never repeated.
  if (includeSteps) {
    for (const step of steps) markUsed(step);
  }
  if (includeExamples) {
    for (const ex of examples) markUsed(ex.content);
  }

  // Reserve a distinct concluding sentence for Final takeaway when it isn't solely the uncertainty note.
  let takeaway: string | undefined;
  if (!isVeryShort && sentences.length >= 3 && options.mode !== 'examples') {
    const lastSentence = cleanInlineMarkdown(sentences[sentences.length - 1]);
    const isSameAsUncertainty =
      Boolean(uncertaintyNote) && normalizeKey(lastSentence) === normalizeKey(uncertaintyNote!);
    if (
      lastSentence.length >= 20 &&
      lastSentence.length <= 260 &&
      !isSameAsUncertainty &&
      !isDuplicateOfExisting(lastSentence) &&
      !HEADING_LINE_PATTERN.test(sentences[sentences.length - 1])
    ) {
      takeaway = lastSentence;
      markUsed(lastSentence);
    }
  }

  if (uncertaintyNote) {
    markUsed(uncertaintyNote);
  }

  const importantPoints: string[] = [];

  if (!isVeryShort) {
    const rankedSentences = sentences
      .map((sentence, idx) => ({
        sentence,
        idx,
        score: scoreSentence(sentence, idx, sentences.length),
      }))
      .sort((a, b) => b.score - a.score || a.idx - b.idx);

    const sectionLeadPoints = sections
      .map((section) => {
        if (section.heading) {
          if (/\b(step-?by-?step|algorithm|procedure|steps|worked example|example|limitations|uncertainty|caveats)\b/i.test(section.heading)) {
            return '';
          }
          const lead = splitIntoSentences(section.body)[0] ?? section.body;
          if (STEP_LINE_PATTERN.test(lead)) return '';
          if (isDuplicateOfExisting(lead)) return '';
          return `${section.heading}: ${lead}`;
        }
        const lead = splitIntoSentences(section.body)[0] ?? '';
        return STEP_LINE_PATTERN.test(lead) ? '' : lead;
      })
      .filter(Boolean);

    const formulaSentences = sentences.filter(
      (s) => FORMULA_PATTERN.test(s) && !STEP_LINE_PATTERN.test(s)
    );

    if (options.mode === 'short') {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 4);
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 4);
      for (const item of bullets) pushUnique(importantPoints, item, 4);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 3);
    } else if (options.mode === 'detailed') {
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 7);
      for (const item of bullets) pushUnique(importantPoints, item, 8);
      for (const f of formulaSentences) pushUnique(importantPoints, f, 8);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 8);
    } else if (options.mode === 'simplify') {
      const shortestFirst = [...rankedSentences]
        .filter((r) => r.sentence.length <= 220 && !STEP_LINE_PATTERN.test(r.sentence))
        .sort((a, b) => a.idx - b.idx);
      for (const f of formulaSentences) pushUnique(importantPoints, f, 5);
      for (const item of shortestFirst) {
        pushUnique(importantPoints, simplifySentence(item.sentence), 5);
      }
      if (importantPoints.length < 2) {
        for (const item of sectionLeadPoints) {
          pushUnique(importantPoints, simplifySentence(item), 4);
        }
      }
    } else if (options.mode === 'examples') {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 3);
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 3);
    } else if (options.mode === 'takeaways') {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 6);
      for (const item of sectionLeadPoints) pushUnique(importantPoints, item, 6);
      for (const item of bullets) pushUnique(importantPoints, item, 6);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 5);
    }
  }

  const summaryBodyText = buildSummaryTextForDuration({
    title,
    overview,
    importantPoints,
    steps: includeSteps ? steps : undefined,
    examples: includeExamples ? examples : undefined,
    takeaway,
  });

  const originLabel =
    options.responseOrigin === 'sample'
      ? 'Demonstration data · Extractive summary'
      : isVeryShort
        ? 'Concise answer · No extra AI call'
        : 'Local extractive summary';

  return {
    mode: options.mode,
    title: title.slice(0, 120),
    overview: overview.slice(0, 460),
    importantPoints,
    ...(includeSteps ? { steps } : {}),
    ...(includeExamples ? { examples } : {}),
    ...(takeaway ? { takeaway } : {}),
    ...(uncertaintyNote ? { uncertaintyNote } : {}),
    engine: 'local',
    generatedAt: new Date().toISOString(),
    estimatedDurationSeconds: estimateReadingDurationSeconds(summaryBodyText),
    sourceWordCount,
    note: `${MODE_LABELS[options.mode]} · ${originLabel}`,
  };
}
