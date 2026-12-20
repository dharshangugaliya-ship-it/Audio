import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOpenAIError } from './openaiErrors.ts';
import { maskApiKey } from './providerStore.ts';

test('normalizeOpenAIError maps invalid API key cleanly without leaking input', () => {
  const result = normalizeOpenAIError({ status: 401, code: 'invalid_api_key', message: 'Incorrect API key provided: sk-secret1234' });
  assert.equal(result.status, 401);
  assert.equal(result.code, 'INVALID_KEY');
  assert.ok(!result.message.includes('sk-secret1234'));
});

test('normalizeOpenAIError detects insufficient credits / quota', () => {
  const result = normalizeOpenAIError({ status: 429, code: 'insufficient_quota', message: 'You exceeded your current quota' });
  assert.equal(result.status, 402);
  assert.equal(result.code, 'INSUFFICIENT_CREDITS');
});

test('normalizeOpenAIError maps rate limits, network errors, empty responses, and server errors', () => {
  assert.equal(normalizeOpenAIError({ status: 429, code: 'rate_limit_exceeded' }).code, 'RATE_LIMIT');
  assert.equal(normalizeOpenAIError({ name: 'APIConnectionError', message: 'Connection error' }).code, 'NETWORK_ERROR');
  assert.equal(normalizeOpenAIError({ code: 'empty_response' }).code, 'EMPTY_RESPONSE');
  assert.equal(normalizeOpenAIError({ status: 503 }).code, 'SERVER_ERROR');
});

test('maskApiKey reveals only last 4 characters safely', () => {
  assert.equal(maskApiKey('sk-proj-abcdef123456wxyz'), '••••wxyz');
  assert.equal(maskApiKey('short'), '••••');
});
