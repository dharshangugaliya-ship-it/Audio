import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLiveResponsePayload, estimateReadingDurationSeconds } from './responseParser.ts';

test('buildLiveResponsePayload preserves complete original response verbatim inside rawText', () => {
  const original = `Quiet spaces depend on light.\n\n## Control contrast\nKeep surface values calm and related.\n\n## Tactile materials\nLinen, stone, and oak soften rooms.`;
  const parsed = buildLiveResponsePayload({
    id: 'chatcmpl-1',
    model: 'gpt-4o-mini',
    rawText: original,
  });

  assert.equal(parsed.rawText, original);
  assert.equal(parsed.origin, 'openai');
  assert.equal(parsed.note, 'OpenAI · gpt-4o-mini · Live response');
  assert.equal(parsed.headline, 'Quiet spaces depend on light.');
  assert.ok(parsed.fullSections.length >= 2);
});

test('buildLiveResponsePayload handles single-paragraph responses cleanly', () => {
  const single = 'Clear typography creates immediate reading order without extra boxes.';
  const parsed = buildLiveResponsePayload({
    id: 'chatcmpl-2',
    model: 'gpt-4o-mini',
    rawText: single,
  });

  assert.equal(parsed.rawText, single);
  assert.equal(parsed.summary, single);
  assert.equal(parsed.fullSections.length, 1);
});

test('estimateReadingDurationSeconds enforces calm minimum duration', () => {
  assert.equal(estimateReadingDurationSeconds('Short text'), 12);
  assert.equal(estimateReadingDurationSeconds('word '.repeat(150)), 60);
});
