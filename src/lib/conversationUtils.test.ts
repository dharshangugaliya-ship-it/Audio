import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendExchangeToConversations,
  createSampleAssistantMessage,
  createUserMessage,
  deriveConversationTitle,
  filterConversations,
  formatDuration,
  formatShortDate,
  getLatestAssistantMessage,
  shouldStartNewConversationForProvider,
} from './conversationUtils';
import { matchSamplePayload } from '../services/ai';
import type { Conversation } from '../types/audio';

test('deriveConversationTitle normalizes whitespace and truncates cleanly', () => {
  assert.equal(deriveConversationTitle('   Calm   typography   '), 'Calm typography');
  const long = 'Explain how proportion, light, and material honesty shape quiet rooms for reading';
  const truncated = deriveConversationTitle(long);
  assert.ok(truncated.endsWith('…'));
  assert.ok(truncated.length <= 47);
});

test('formatDuration produces padded tabular timestamps', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(104), '1:44');
  assert.equal(formatDuration(-12), '0:00');
});

test('formatShortDate formats relative days accurately', () => {
  const ref = new Date('2026-12-19T12:00:00.000Z');
  assert.equal(formatShortDate('2026-12-19T08:00:00.000Z', ref), 'Today');
  assert.equal(formatShortDate('2026-12-18T08:00:00.000Z', ref), 'Yesterday');
  assert.equal(formatShortDate('2026-12-16T08:00:00.000Z', ref), '3d ago');
});

test('matchSamplePayload matches domain keywords and marks response as Phase 1 sample', () => {
  const matched = matchSamplePayload({
    prompt: 'How do I make a room feel calm without feeling empty?',
    providerId: 'anthropic',
    conversationId: 'c1',
  });
  assert.ok(matched.headline.includes('proportion'));
  assert.equal(matched.note, 'Demonstration data · Sample response');

  const fallback = matchSamplePayload({
    prompt: 'What is the orbital period of Ceres?',
    providerId: 'google',
    conversationId: 'c2',
  });
  assert.ok(fallback.summary.includes('Google'));
  assert.ok(fallback.summary.includes('demonstration interface'));
});

test('appendExchangeToConversations keeps same-provider turns together and isolates different providers', () => {
  const user1 = createUserMessage('u1', 'Quiet spaces', 'anthropic', '2026-12-19T10:00:00.000Z');
  const payload = matchSamplePayload({
    prompt: 'Quiet spaces',
    providerId: 'anthropic',
    conversationId: 'new-1',
  });
  const assistant1 = createSampleAssistantMessage('a1', payload, 'anthropic', '2026-12-19T10:00:01.000Z');

  const created = appendExchangeToConversations([], {
    activeConversationId: null,
    newConversationId: 'new-1',
    userMessage: user1,
    assistantMessage: assistant1,
    providerId: 'anthropic',
    timestamp: '2026-12-19T10:00:01.000Z',
  });

  assert.equal(created.conversations.length, 1);
  assert.equal(created.activeId, 'new-1');
  assert.equal(created.conversations[0].messages.length, 2);
  assert.equal(shouldStartNewConversationForProvider(created.conversations[0], 'anthropic'), false);
  assert.equal(shouldStartNewConversationForProvider(created.conversations[0], 'openai'), true);

  // Follow-up with the same provider appends cleanly.
  const followUser = createUserMessage('u1b', 'More on lighting', 'anthropic', '2026-12-19T10:02:00.000Z');
  const followAsst = createSampleAssistantMessage('a1b', payload, 'anthropic', '2026-12-19T10:02:01.000Z');
  const sameProvider = appendExchangeToConversations(created.conversations, {
    activeConversationId: 'new-1',
    newConversationId: 'unused-id',
    userMessage: followUser,
    assistantMessage: followAsst,
    providerId: 'anthropic',
    timestamp: '2026-12-19T10:02:01.000Z',
  });

  assert.equal(sameProvider.conversations.length, 1);
  assert.equal(sameProvider.activeId, 'new-1');
  assert.equal(sameProvider.conversations[0].messages.length, 4);
  assert.equal(sameProvider.conversations[0].providerId, 'anthropic');

  // Submitting under a different provider creates a new isolated thread and preserves the original.
  const user2 = createUserMessage('u2', 'Follow up memo', 'openai', '2026-12-19T10:05:00.000Z');
  const assistant2 = createSampleAssistantMessage('a2', payload, 'openai', '2026-12-19T10:05:01.000Z');
  const isolated = appendExchangeToConversations(sameProvider.conversations, {
    activeConversationId: 'new-1',
    newConversationId: 'new-2',
    userMessage: user2,
    assistantMessage: assistant2,
    providerId: 'openai',
    timestamp: '2026-12-19T10:05:01.000Z',
  });

  assert.equal(isolated.conversations.length, 2);
  assert.equal(isolated.activeId, 'new-2');
  assert.equal(isolated.conversations[0].providerId, 'openai');
  assert.equal(isolated.conversations[0].messages.length, 2);
  assert.equal(getLatestAssistantMessage(isolated.conversations[0])?.id, 'a2');

  const preservedAnthropic = isolated.conversations.find((c) => c.id === 'new-1');
  assert.ok(preservedAnthropic);
  assert.equal(preservedAnthropic.providerId, 'anthropic');
  assert.equal(preservedAnthropic.messages.length, 4);

  // Switching again to Grok (xAI) creates a third isolated thread without touching Claude or GPT.
  const user3 = createUserMessage('u3', 'Compare sorting bounds', 'xai', '2026-12-19T10:10:00.000Z');
  const assistant3 = createSampleAssistantMessage('a3', payload, 'xai', '2026-12-19T10:10:01.000Z');
  const threeWay = appendExchangeToConversations(isolated.conversations, {
    activeConversationId: 'new-2',
    newConversationId: 'new-3',
    userMessage: user3,
    assistantMessage: assistant3,
    providerId: 'xai',
    timestamp: '2026-12-19T10:10:01.000Z',
  });

  assert.equal(threeWay.conversations.length, 3);
  assert.equal(threeWay.activeId, 'new-3');
  assert.equal(threeWay.conversations[0].providerId, 'xai');
  assert.equal(threeWay.conversations.find((c) => c.id === 'new-2')?.providerId, 'openai');
  assert.equal(threeWay.conversations.find((c) => c.id === 'new-1')?.providerId, 'anthropic');

  // Switching again to Gemini (Google) creates a fourth isolated thread without touching the other three.
  const user4 = createUserMessage('u4', 'Summarize light refraction', 'google', '2026-12-19T10:15:00.000Z');
  const assistant4 = createSampleAssistantMessage('a4', payload, 'google', '2026-12-19T10:15:01.000Z');
  const fourWay = appendExchangeToConversations(threeWay.conversations, {
    activeConversationId: 'new-3',
    newConversationId: 'new-4',
    userMessage: user4,
    assistantMessage: assistant4,
    providerId: 'google',
    timestamp: '2026-12-19T10:15:01.000Z',
  });

  assert.equal(fourWay.conversations.length, 4);
  assert.equal(fourWay.activeId, 'new-4');
  assert.equal(fourWay.conversations[0].providerId, 'google');
  assert.equal(fourWay.conversations.find((c) => c.id === 'new-3')?.providerId, 'xai');
  assert.equal(fourWay.conversations.find((c) => c.id === 'new-2')?.providerId, 'openai');
  assert.equal(fourWay.conversations.find((c) => c.id === 'new-1')?.providerId, 'anthropic');
});

test('filterConversations searches title and message text case-insensitively', () => {
  const sample: Conversation[] = [
    {
      id: 'c1',
      title: 'Calm architecture',
      providerId: 'anthropic',
      updatedAt: '2026-12-19T10:00:00.000Z',
      messages: [createUserMessage('m1', 'Tell me about lime plaster walls', 'anthropic', '2026-12-19T10:00:00.000Z')],
    },
    {
      id: 'c2',
      title: 'Executive brief',
      providerId: 'openai',
      updatedAt: '2026-12-19T09:00:00.000Z',
      messages: [createUserMessage('m2', 'Edit this memo', 'openai', '2026-12-19T09:00:00.000Z')],
    },
  ];

  assert.equal(filterConversations(sample, '').length, 2);
  assert.equal(filterConversations(sample, 'plaster').length, 1);
  assert.equal(filterConversations(sample, 'plaster')[0].id, 'c1');
  assert.equal(filterConversations(sample, 'nonexistent').length, 0);
});
