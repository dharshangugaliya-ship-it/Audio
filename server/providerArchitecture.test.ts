import test from 'node:test';
import assert from 'node:assert/strict';
import { isServerProviderId } from './types.ts';
import {
  clearRuntimeProviderKey,
  clearRuntimeProviderModel,
  getActiveProviderKey,
  getAllProviderStatuses,
  getConfiguredProviderModel,
  getProviderStatus,
  setRuntimeProviderKey,
  setRuntimeProviderModel,
} from './providerStore.ts';
import { normalizeProviderError } from './providerErrors.ts';
import { buildLiveResponsePayload } from './responseParser.ts';
import { parseModelStructuredSummary } from './summarizationParser.ts';

test('isServerProviderId allows OpenAI, Anthropic, xAI, and Google live server providers', () => {
  assert.equal(isServerProviderId('openai'), true);
  assert.equal(isServerProviderId('anthropic'), true);
  assert.equal(isServerProviderId('xai'), true);
  assert.equal(isServerProviderId('google'), true);
  assert.equal(isServerProviderId('grok'), false);
  assert.equal(isServerProviderId('local'), false);
  assert.equal(isServerProviderId(null), false);
});

test('providerStore keeps OpenAI, Anthropic, xAI, and Google credentials strictly isolated', () => {
  clearRuntimeProviderKey('openai');
  clearRuntimeProviderKey('anthropic');
  clearRuntimeProviderKey('xai');
  clearRuntimeProviderKey('google');

  setRuntimeProviderKey('anthropic', 'sk-ant-test-key-1234');
  setRuntimeProviderKey('xai', 'xai-test-key-5678');
  setRuntimeProviderKey('google', 'AIza-test-key-9012');

  assert.equal(getActiveProviderKey('anthropic').source, 'runtime');
  assert.equal(getProviderStatus('anthropic').maskedHint, '••••1234');
  assert.equal(getProviderStatus('anthropic').vendor, 'Anthropic');
  assert.equal(getProviderStatus('anthropic').displayName, 'Claude');

  assert.equal(getActiveProviderKey('xai').source, 'runtime');
  assert.equal(getProviderStatus('xai').maskedHint, '••••5678');
  assert.equal(getProviderStatus('xai').vendor, 'xAI');
  assert.equal(getProviderStatus('xai').displayName, 'Grok');

  assert.equal(getActiveProviderKey('google').source, 'runtime');
  assert.equal(getProviderStatus('google').maskedHint, '••••9012');
  assert.equal(getProviderStatus('google').vendor, 'Google');
  assert.equal(getProviderStatus('google').displayName, 'Gemini');

  assert.equal(getProviderStatus('openai').source === 'runtime', false);
  assert.notEqual(getProviderStatus('openai').maskedHint, '••••1234');
  assert.notEqual(getProviderStatus('openai').maskedHint, '••••5678');
  assert.notEqual(getProviderStatus('openai').maskedHint, '••••9012');

  const all = getAllProviderStatuses();
  assert.equal(all.length, 4);
  assert.deepEqual(
    all.map((s) => s.providerId),
    ['openai', 'anthropic', 'xai', 'google']
  );

  // Clearing one provider must never affect the others.
  setRuntimeProviderKey('openai', 'sk-openai-test-key-9876');
  clearRuntimeProviderKey('google');
  assert.equal(getActiveProviderKey('google').source === 'runtime', false);
  assert.equal(getActiveProviderKey('xai').source, 'runtime');
  assert.equal(getActiveProviderKey('anthropic').source, 'runtime');
  assert.equal(getActiveProviderKey('openai').source, 'runtime');

  clearRuntimeProviderKey('xai');
  clearRuntimeProviderKey('anthropic');
  clearRuntimeProviderKey('openai');
});

test('providerStore validates configurable models strictly per provider', () => {
  clearRuntimeProviderModel('xai');
  clearRuntimeProviderModel('anthropic');

  assert.equal(getConfiguredProviderModel('xai'), 'grok-4.7');
  assert.equal(setRuntimeProviderModel('xai', 'nonexistent-model-xyz'), null);

  const updated = setRuntimeProviderModel('xai', 'grok-4.1-fast');
  assert.ok(updated);
  assert.equal(updated.model, 'grok-4.1-fast');
  assert.equal(getConfiguredProviderModel('xai'), 'grok-4.1-fast');
  // Must not bleed into Anthropic or OpenAI.
  assert.equal(getConfiguredProviderModel('anthropic'), 'claude-sonnet-5-5');

  clearRuntimeProviderModel('xai');
  assert.equal(getConfiguredProviderModel('xai'), 'grok-4.7');

  clearRuntimeProviderModel('google');
  assert.equal(getConfiguredProviderModel('google'), 'gemini-helium');
  assert.equal(setRuntimeProviderModel('google', 'gemini-1.5-pro'), null);
  const geminiUpdated = setRuntimeProviderModel('google', 'gemini-3.5-flash-lite');
  assert.ok(geminiUpdated);
  assert.equal(geminiUpdated.model, 'gemini-3.5-flash-lite');
  clearRuntimeProviderModel('google');
});

test('normalizeProviderError handles Anthropic-specific error shapes clearly', () => {
  const creditErr = normalizeProviderError('Anthropic', {
    status: 400,
    message: 'Your credit balance is too low to access the Anthropic API.',
  });
  assert.equal(creditErr.code, 'INSUFFICIENT_CREDITS');
  assert.equal(creditErr.status, 402);
  assert.ok(creditErr.message.includes('Anthropic'));

  const authErr = normalizeProviderError('Anthropic', {
    status: 401,
    error: { type: 'authentication_error', message: 'invalid x-api-key' },
  });
  assert.equal(authErr.code, 'INVALID_KEY');
  assert.equal(authErr.status, 401);

  const overloadErr = normalizeProviderError('Anthropic', {
    status: 529,
    error: { type: 'overloaded_error', message: 'Overloaded' },
  });
  assert.equal(overloadErr.code, 'RATE_LIMIT');
  assert.equal(overloadErr.status, 429);

  const rateLimitErr = normalizeProviderError('Anthropic', {
    status: 429,
    error: { type: 'rate_limit_error', message: 'Rate limited' },
  });
  assert.equal(rateLimitErr.code, 'RATE_LIMIT');

  const emptyErr = normalizeProviderError('Anthropic', { code: 'empty_response' });
  assert.equal(emptyErr.code, 'EMPTY_RESPONSE');

  const networkErr = normalizeProviderError('Anthropic', {
    name: 'APIConnectionTimeoutError',
    message: 'Request timed out',
  });
  assert.equal(networkErr.code, 'NETWORK_ERROR');
  assert.equal(networkErr.status, 503);
});

test('normalizeProviderError handles xAI Grok error shapes clearly', () => {
  const authErr = normalizeProviderError('xAI', {
    status: 401,
    message: 'Invalid bearer token provided',
  });
  assert.equal(authErr.code, 'INVALID_KEY');
  assert.equal(authErr.status, 401);
  assert.ok(authErr.message.includes('xAI'));

  const billingErr = normalizeProviderError('xAI', {
    status: 403,
    message: 'Your team has exhausted its monthly spending limit.',
  });
  assert.equal(billingErr.code, 'INSUFFICIENT_CREDITS');
  assert.equal(billingErr.status, 402);

  const rateErr = normalizeProviderError('xAI', {
    status: 429,
    message: 'Rate limit exceeded',
  });
  assert.equal(rateErr.code, 'RATE_LIMIT');
  assert.equal(rateErr.status, 429);

  const networkErr = normalizeProviderError('xAI', {
    code: 'ECONNREFUSED',
    message: 'connect ECONNREFUSED',
  });
  assert.equal(networkErr.code, 'NETWORK_ERROR');
  assert.equal(networkErr.status, 503);

  const emptyErr = normalizeProviderError('xAI', { code: 'empty_response' });
  assert.equal(emptyErr.code, 'EMPTY_RESPONSE');
});

test('buildLiveResponsePayload preserves raw text verbatim with Anthropic and xAI attribution', () => {
  const rawClaude = '## Overview\nClaude structures calm, thoughtful prose.\n\nDetails remain verbatim.';
  const claudePayload = buildLiveResponsePayload({
    id: 'msg-ant-1',
    model: 'claude-sonnet-5-5',
    rawText: rawClaude,
    origin: 'anthropic',
    vendorLabel: 'Anthropic',
  });
  assert.equal(claudePayload.origin, 'anthropic');
  assert.equal(claudePayload.rawText, rawClaude);
  assert.equal(claudePayload.note, 'Anthropic · claude-sonnet-5-5 · Live response');

  const rawGrok = 'Grok responds directly with concise technical clarity.\n\nEquations like O(log n) stay exact.';
  const grokPayload = buildLiveResponsePayload({
    id: 'msg-xai-1',
    model: 'grok-4.7',
    rawText: rawGrok,
    origin: 'xai',
    vendorLabel: 'xAI',
  });
  assert.equal(grokPayload.origin, 'xai');
  assert.equal(grokPayload.rawText, rawGrok);
  assert.equal(grokPayload.note, 'xAI · grok-4.7 · Live response');
});

test('parseModelStructuredSummary attributes shared summaries to Anthropic and xAI engines', () => {
  const json = JSON.stringify({
    title: 'Calm Architecture Notes',
    overview: 'Proportion and diffused light create calm rooms.',
    importantPoints: ['Use matte finishes.', 'Reserve contrast for focal lines.'],
    takeaway: 'Let proportion carry the room before adding objects.',
  });

  const claudeSummary = parseModelStructuredSummary({
    rawJson: json,
    mode: 'short',
    originalResponse: 'Proportion and diffused light create calm rooms. Use matte finishes.',
    model: 'claude-sonnet-5-5',
    engine: 'anthropic',
  });
  assert.ok(claudeSummary);
  assert.equal(claudeSummary.engine, 'anthropic');
  assert.equal(claudeSummary.note, 'Short summary · Anthropic · claude-sonnet-5-5');

  const grokSummary = parseModelStructuredSummary({
    rawJson: json,
    mode: 'detailed',
    originalResponse: 'Proportion and diffused light create calm rooms. Use matte finishes.',
    model: 'grok-4.7',
    engine: 'xai',
  });
  assert.ok(grokSummary);
  assert.equal(grokSummary.engine, 'xai');
  assert.equal(grokSummary.note, 'Detailed summary · xAI · grok-4.7');

  const geminiSummary = parseModelStructuredSummary({
    rawJson: json,
    mode: 'takeaways',
    originalResponse: 'Proportion and diffused light create calm rooms. Use matte finishes.',
    model: 'gemini-helium',
    engine: 'google',
  });
  assert.ok(geminiSummary);
  assert.equal(geminiSummary.engine, 'google');
  assert.equal(geminiSummary.note, 'Key takeaways · Google · gemini-helium');
});

test('normalizeProviderError handles Google Gemini error shapes clearly', () => {
  const invalidErr = normalizeProviderError('Google', {
    status: 400,
    message: 'API_KEY_INVALID: API key not valid. Please pass a valid API key.',
  });
  assert.equal(invalidErr.code, 'INVALID_KEY');
  assert.equal(invalidErr.status, 401);
  assert.ok(invalidErr.message.includes('Google'));

  const permErr = normalizeProviderError('Google', {
    status: 403,
    message: 'PERMISSION_DENIED: Request had insufficient authentication scopes.',
  });
  assert.equal(permErr.code, 'INVALID_KEY');
  assert.equal(permErr.status, 403);

  const quotaErr = normalizeProviderError('Google', {
    status: 429,
    message: 'RESOURCE_EXHAUSTED: Quota exceeded for quota metric.',
  });
  assert.equal(quotaErr.code, 'RATE_LIMIT');
  assert.equal(quotaErr.status, 429);

  const emptyErr = normalizeProviderError('Google', { code: 'empty_response' });
  assert.equal(emptyErr.code, 'EMPTY_RESPONSE');

  const networkErr = normalizeProviderError('Google', {
    code: 'ETIMEDOUT',
    message: 'network timed out',
  });
  assert.equal(networkErr.code, 'NETWORK_ERROR');
  assert.equal(networkErr.status, 503);
});

test('buildLiveResponsePayload preserves raw text verbatim with Google Gemini attribution', () => {
  const rawGemini = 'Gemini synthesizes complex ideas clearly.\n\nFormula: E = mc^2 stays exact.';
  const geminiPayload = buildLiveResponsePayload({
    id: 'int-gem-1',
    model: 'gemini-helium',
    rawText: rawGemini,
    origin: 'google',
    vendorLabel: 'Google',
  });
  assert.equal(geminiPayload.origin, 'google');
  assert.equal(geminiPayload.rawText, rawGemini);
  assert.equal(geminiPayload.note, 'Google · gemini-helium · Live response');
});
