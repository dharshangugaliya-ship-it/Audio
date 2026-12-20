import { isLiveProviderId, type AssistantResponsePayload, type ChatMessage } from '../services/ai';
import type { StructuredSummary, SummaryMode } from '../services/summarization';

/**
 * Retrieves the canonical complete original response text verbatim without
 * ever mutating or replacing it with a summary.
 */
export function getOriginalResponseText(response: AssistantResponsePayload): string {
  if (response.rawText && response.rawText.trim().length > 0) {
    return response.rawText;
  }

  const blocks: string[] = [];
  if (response.headline?.trim()) {
    blocks.push(response.headline.trim());
  }
  if (response.summary?.trim() && response.summary.trim() !== response.headline?.trim()) {
    blocks.push(response.summary.trim());
  }
  for (const section of response.fullSections) {
    if (section.heading?.trim()) {
      blocks.push(`## ${section.heading.trim()}\n${section.body.trim()}`);
    } else if (section.body.trim()) {
      blocks.push(section.body.trim());
    }
  }
  return blocks.join('\n\n').trim();
}

export function getActiveSummary(
  response: AssistantResponsePayload | undefined,
  mode?: SummaryMode
): StructuredSummary | null {
  if (!response?.summaries) {
    return null;
  }
  const targetMode = mode ?? response.activeSummaryMode ?? 'short';
  return response.summaries[targetMode] ?? null;
}

export function formatStructuredSummaryForClipboard(
  summary: StructuredSummary,
  responseOrigin: 'openai' | 'anthropic' | 'xai' | 'google' | 'sample' = 'sample'
): string {
  const lines: string[] = [summary.title, '', summary.overview];

  if (summary.importantPoints.length > 0) {
    lines.push('', 'Important points');
    for (const point of summary.importantPoints) {
      lines.push(`• ${point}`);
    }
  }

  if (summary.steps && summary.steps.length > 0) {
    lines.push('', 'Step-by-step');
    summary.steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step}`);
    });
  }

  if (summary.examples && summary.examples.length > 0) {
    lines.push('', 'Examples');
    for (const ex of summary.examples) {
      lines.push(`- ${ex.label}: ${ex.content}`);
    }
  }

  if (summary.takeaway) {
    lines.push('', `Takeaway: ${summary.takeaway}`);
  }

  if (summary.uncertaintyNote) {
    lines.push('', `Uncertainty & caveats: ${summary.uncertaintyNote}`);
  }

  const originTag = isLiveProviderId(responseOrigin)
    ? `[AUDIO summary · ${summary.note}]`
    : `[Demonstration data · ${summary.note}]`;
  lines.push('', originTag);
  return lines.join('\n');
}

export function formatOriginalResponseForClipboard(message: ChatMessage): string {
  const response = message.response;
  if (!response) {
    return message.text;
  }
  const fullText = getOriginalResponseText(response);
  if (isLiveProviderId(response.origin)) {
    const vendorLabel =
      response.origin === 'anthropic'
        ? 'Anthropic'
        : response.origin === 'xai'
          ? 'xAI'
          : response.origin === 'google'
            ? 'Google'
            : 'OpenAI';
    const modelLabel = response.model ? ` · ${response.model}` : '';
    return `${fullText}\n\n[Original complete response · ${vendorLabel}${modelLabel} — AUDIO]`;
  }
  return `${fullText}\n\n[Original demonstration response — AUDIO]`;
}

export function updateMessageSummaryCache(
  response: AssistantResponsePayload,
  summary: StructuredSummary
): AssistantResponsePayload {
  return {
    ...response,
    // Always preserve original verbatim text untouched.
    rawText: getOriginalResponseText(response),
    activeSummaryMode: summary.mode,
    summaries: {
      ...(response.summaries ?? {}),
      [summary.mode]: summary,
    },
  };
}
