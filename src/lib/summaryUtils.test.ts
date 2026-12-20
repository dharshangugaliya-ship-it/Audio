import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOriginalResponseForClipboard,
  formatStructuredSummaryForClipboard,
  getActiveSummary,
  getOriginalResponseText,
  updateMessageSummaryCache,
} from './summaryUtils';
import type { AssistantResponsePayload, ChatMessage } from '../services/ai';
import type { StructuredSummary } from '../services/summarization';

const basePayload: AssistantResponsePayload = {
  headline: 'Binary search runs in O(log n).',
  summary: 'Halves the interval each step.',
  rawText: 'Exact original verbatim text with T(n) = T(n / 2) + O(1).',
  fullSections: [{ heading: 'Formula', body: 'T(n) = T(n / 2) + O(1)' }],
  audioDurationSeconds: 60,
  note: 'OpenAI · gpt-4o-mini · Live response',
  model: 'gpt-4o-mini',
  origin: 'openai',
};

const shortSummary: StructuredSummary = {
  mode: 'short',
  title: 'Binary search complexity',
  overview: 'Binary search halves the remaining sorted interval on every check.',
  importantPoints: ['Worst-case time is T(n) = T(n / 2) + O(1).'],
  uncertaintyNote: 'Cache locality may affect practical runtime.',
  engine: 'openai',
  model: 'gpt-4o-mini',
  generatedAt: '2026-12-20T06:00:00.000Z',
  estimatedDurationSeconds: 18,
  sourceWordCount: 12,
  note: 'Short summary · OpenAI · gpt-4o-mini',
};

test('updateMessageSummaryCache preserves exact rawText and caches summaries by mode', () => {
  const updated = updateMessageSummaryCache(basePayload, shortSummary);

  assert.equal(updated.rawText, basePayload.rawText);
  assert.equal(updated.activeSummaryMode, 'short');
  assert.deepEqual(getActiveSummary(updated, 'short'), shortSummary);
  assert.equal(getActiveSummary(updated, 'detailed'), null);
});

test('getOriginalResponseText reconstructs full sections when rawText is absent', () => {
  const samplePayload: AssistantResponsePayload = {
    headline: 'Title line',
    summary: 'Overview line',
    fullSections: [{ heading: 'Section A', body: 'Body A' }],
    audioDurationSeconds: 45,
    note: 'Demonstration data · Sample response',
  };

  const reconstructed = getOriginalResponseText(samplePayload);
  assert.ok(reconstructed.includes('Title line'));
  assert.ok(reconstructed.includes('Overview line'));
  assert.ok(reconstructed.includes('## Section A'));
  assert.ok(reconstructed.includes('Body A'));
});

test('clipboard formatters copy summary and original versions independently', () => {
  const msg: ChatMessage = {
    id: 'm1',
    role: 'assistant',
    createdAt: '2026-12-20T06:00:00.000Z',
    providerId: 'openai',
    text: basePayload.headline,
    response: updateMessageSummaryCache(basePayload, shortSummary),
  };

  const summaryClip = formatStructuredSummaryForClipboard(shortSummary, 'openai');
  assert.ok(summaryClip.includes('Binary search complexity'));
  assert.ok(summaryClip.includes('T(n) = T(n / 2) + O(1)'));
  assert.ok(summaryClip.includes('Uncertainty & caveats'));

  const originalClip = formatOriginalResponseForClipboard(msg);
  assert.ok(originalClip.startsWith(basePayload.rawText!));
  assert.ok(originalClip.includes('Original complete response'));
});
