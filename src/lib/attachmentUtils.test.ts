import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAnswerForClipboard,
  formatFileSize,
  isSupportedAttachment,
  sanitizeProviderId,
  toggleSavedId,
  validateAttachmentFiles,
} from './attachmentUtils';
import type { ChatMessage } from '../services/ai';

test('isSupportedAttachment accepts PDF and text files and rejects unsupported types', () => {
  assert.equal(isSupportedAttachment({ name: 'report.pdf', size: 1024, type: 'application/pdf' }), true);
  assert.equal(isSupportedAttachment({ name: 'notes.txt', size: 512, type: 'text/plain' }), true);
  assert.equal(isSupportedAttachment({ name: 'outline.md', size: 512, type: '' }), true);
  assert.equal(isSupportedAttachment({ name: 'photo.png', size: 1024, type: 'image/png' }), false);
  assert.equal(isSupportedAttachment({ name: 'app.exe', size: 1024, type: 'application/octet-stream' }), false);
});

test('validateAttachmentFiles deduplicates, filters unsupported types, and flags oversized files', () => {
  const result = validateAttachmentFiles(
    [
      { name: 'brief.pdf', size: 2048, type: 'application/pdf' },
      { name: 'brief.pdf', size: 2048, type: 'application/pdf' },
      { name: 'image.jpg', size: 1000, type: 'image/jpeg' },
      { name: 'huge.pdf', size: 25 * 1024 * 1024, type: 'application/pdf' },
      { name: 'notes.txt', size: 420, type: 'text/plain' },
    ],
    [{ id: 'existing-1', name: 'old.txt', sizeBytes: 100, mimeType: 'text/plain' }]
  );

  assert.equal(result.accepted.length, 2);
  assert.deepEqual(
    result.accepted.map((item) => item.name),
    ['brief.pdf', 'notes.txt']
  );
  assert.deepEqual(result.rejectedNames, ['image.jpg']);
  assert.deepEqual(result.oversizedNames, ['huge.pdf']);
});

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(400), '400 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(45000), '44 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.5 MB');
});

test('formatAnswerForClipboard formats structured text and clearly labels demonstration data', () => {
  const msg: ChatMessage = {
    id: 'a1',
    role: 'assistant',
    createdAt: '2026-12-19T12:00:00.000Z',
    providerId: 'anthropic',
    text: 'Headline',
    isSample: true,
    response: {
      headline: 'Lead with clarity.',
      summary: 'A concise overview.',
      fullSections: [{ heading: 'First point', body: 'Supporting detail.' }],
      audioDurationSeconds: 60,
      note: 'Demonstration data · Sample response',
    },
  };

  const formatted = formatAnswerForClipboard(msg);
  assert.ok(formatted.includes('Lead with clarity.'));
  assert.ok(formatted.includes('First point'));
  assert.ok(formatted.includes('Demonstration data'));
});

test('toggleSavedId adds and removes message IDs cleanly', () => {
  assert.deepEqual(toggleSavedId([], 'm1'), ['m1']);
  assert.deepEqual(toggleSavedId(['m1'], 'm2'), ['m2', 'm1']);
  assert.deepEqual(toggleSavedId(['m2', 'm1'], 'm1'), ['m2']);
});

test('sanitizeProviderId falls back cleanly on unknown values', () => {
  assert.equal(sanitizeProviderId('openai', 'anthropic'), 'openai');
  assert.equal(sanitizeProviderId('unknown', 'google'), 'google');
});
