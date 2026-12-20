import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ChatMessage } from '../ai';
import type { StructuredSummary } from '../summarization';
import {
  buildMessageSpeechText,
  buildSummarySpeechText,
  estimateSpeechDurationSeconds,
  parsePlaybackSpeed,
  prepareTextForSpeech,
  splitTextIntoSpeechChunks,
} from './speechText';
import {
  mapMediaDeviceError,
  mapSpeechRecognitionError,
  mapSpeechSynthesisError,
  mergeTranscriptIntoDraft,
} from './voiceErrors';

describe('speechText utilities', () => {
  it('parses all supported playback speeds accurately', () => {
    assert.equal(parsePlaybackSpeed('0.75×'), 0.75);
    assert.equal(parsePlaybackSpeed('1.0×'), 1);
    assert.equal(parsePlaybackSpeed('1.25×'), 1.25);
    assert.equal(parsePlaybackSpeed('1.5×'), 1.5);
    assert.equal(parsePlaybackSpeed('2.0×'), 2);
  });

  it('scales estimated duration inversely with playback speed', () => {
    const sample = Array.from({ length: 158 }, () => 'word').join(' ');
    const base = estimateSpeechDurationSeconds(sample, '1.0×');
    const fast = estimateSpeechDurationSeconds(sample, '2.0×');
    const slow = estimateSpeechDurationSeconds(sample, '0.75×');
    assert.equal(base, 60);
    assert.equal(fast, 30);
    assert.ok(slow > base);
    assert.equal(estimateSpeechDurationSeconds('   ', '1.0×'), 0);
  });

  it('strips markdown ornament while preserving numbers, formulas, terminology, and punctuation', () => {
    const input = [
      '## Snell Law Overview',
      'Use **n1 * sin(theta1) = n2 * sin(theta2)** for refraction at `20°C` and `98.6%` confidence.',
      '- Efficiency is `O(n log n)` with latency ≤ 45 ms and error ± 0.05%.',
      '- Temperature shift: 25 °C → 30 °C, cost $42.50, version v2.4.0.',
      '```text',
      'E = mc^2',
      '```',
    ].join('\n\n');

    const prepared = prepareTextForSpeech(input);
    assert.ok(!prepared.includes('##'));
    assert.ok(!prepared.includes('**'));
    assert.ok(!prepared.includes('```'));
    assert.ok(prepared.includes('n1 * sin(theta1) = n2 * sin(theta2)'));
    assert.ok(prepared.includes('O(n log n)'));
    assert.ok(prepared.includes('98.6%'));
    assert.ok(prepared.includes('$42.50'));
    assert.ok(prepared.includes('v2.4.0'));
    assert.ok(prepared.includes('E = mc^2'));
    assert.ok(prepared.includes('less than or equal to 45 ms'));
    assert.ok(prepared.includes('plus or minus 0.05%'));
    assert.ok(prepared.includes('25 degrees Celsius'));
    assert.ok(prepared.includes('leads to 30 degrees Celsius'));
    assert.ok(prepared.includes('Snell Law Overview.'));
  });

  it('builds structured summary speech text including all populated sections', () => {
    const summary: StructuredSummary = {
      mode: 'detailed',
      title: 'Refraction Principles',
      overview: 'Light bends according to n1 * sin(theta1) = n2 * sin(theta2).',
      importantPoints: ['Index n depends on wavelength.', 'Frequency stays constant.'],
      steps: ['Measure theta1.', 'Apply Snell law.'],
      examples: [{ label: 'Air to glass', content: 'n1 ≈ 1.00 and n2 ≈ 1.50.' }],
      takeaway: 'Higher index bends light closer to the normal.',
      uncertaintyNote: 'Dispersion alters exact angles.',
      engine: 'google',
      generatedAt: '2026-12-20T00:00:00.000Z',
      estimatedDurationSeconds: 30,
      sourceWordCount: 120,
      note: 'Detailed summary · Google',
    };

    const spoken = buildSummarySpeechText(summary);
    assert.ok(spoken.includes('Refraction Principles.'));
    assert.ok(spoken.includes('Important points.'));
    assert.ok(spoken.includes('Step by step.'));
    assert.ok(spoken.includes('Step 1. Measure theta1.'));
    assert.ok(spoken.includes('Examples.'));
    assert.ok(spoken.includes('Air to glass:'));
    assert.ok(spoken.includes('approximately 1.00'));
    assert.ok(spoken.includes('Takeaway.'));
    assert.ok(spoken.includes('Note on uncertainty.'));
  });

  it('switches cleanly between summary and original full response text', () => {
    const message: ChatMessage = {
      id: 'asst-1',
      role: 'assistant',
      providerId: 'google',
      text: 'Summary headline',
      createdAt: '2026-12-20T00:00:00.000Z',
      isSample: false,
      status: 'ready',
      response: {
        origin: 'google',
        model: 'gemini-helium',
        headline: 'Snell Law',
        summary: 'Brief overview.',
        rawText: 'Full verbatim derivation: n1 * sin(theta1) = n2 * sin(theta2) with n1 = 1.0003.',
        fullSections: [],
        audioDurationSeconds: 20,
        note: 'Google · gemini-helium',
        activeSummaryMode: 'short',
        summaries: {
          short: {
            mode: 'short',
            title: 'Snell Law Summary',
            overview: 'Light bends at optical boundaries.',
            importantPoints: ['Ratio of sines matches index ratio.'],
            takeaway: 'Higher refractive index reduces the angle.',
            engine: 'google',
            generatedAt: '2026-12-20T00:00:00.000Z',
            estimatedDurationSeconds: 12,
            sourceWordCount: 15,
            note: 'Short summary',
          },
        },
      },
    };

    const summaryText = buildMessageSpeechText(message, 'summary');
    const fullText = buildMessageSpeechText(message, 'full');

    assert.ok(summaryText.includes('Snell Law Summary.'));
    assert.ok(!summaryText.includes('1.0003'));
    assert.ok(fullText.includes('n1 * sin(theta1) = n2 * sin(theta2)'));
    assert.ok(fullText.includes('1.0003'));
  });

  it('chunks long passages without exceeding max length or dropping words', () => {
    const longText = Array.from(
      { length: 12 },
      (_, idx) => `Sentence ${idx + 1} explains refraction using careful optical measurements.`
    ).join(' ');

    const chunks = splitTextIntoSpeechChunks(longText, 180);
    assert.ok(chunks.length >= 4);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 180);
    }
    assert.equal(chunks.join(' '), longText);
  });

  it('splits oversized single sentences safely at clause or word boundaries', () => {
    const oversized =
      'Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega';
    const chunks = splitTextIntoSpeechChunks(oversized, 45);
    assert.ok(chunks.length >= 3);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 45);
    }
    assert.equal(chunks.join(' '), oversized);
  });
});

describe('voiceErrors and draft merging', () => {
  it('maps SpeechRecognition error codes to clear user messages', () => {
    assert.equal(mapSpeechRecognitionError('not-allowed').code, 'PERMISSION_DENIED');
    assert.equal(mapSpeechRecognitionError('service-not-allowed').code, 'PERMISSION_DENIED');
    assert.equal(mapSpeechRecognitionError('audio-capture').code, 'NO_MICROPHONE');
    assert.equal(mapSpeechRecognitionError('no-speech').code, 'NO_SPEECH');
    assert.equal(mapSpeechRecognitionError('network').code, 'NETWORK');
    assert.equal(mapSpeechRecognitionError('aborted').code, 'ABORTED');
    assert.equal(mapSpeechRecognitionError('something-else').code, 'UNKNOWN');
  });

  it('maps MediaDevices permission and unavailable device errors gracefully', () => {
    assert.equal(mapMediaDeviceError({ name: 'NotAllowedError' }).code, 'PERMISSION_DENIED');
    assert.equal(mapMediaDeviceError({ name: 'NotFoundError' }).code, 'NO_MICROPHONE');
    assert.equal(mapMediaDeviceError({ name: 'NotReadableError' }).code, 'AUDIO_CAPTURE');
    assert.equal(mapMediaDeviceError(new Error('boom')).code, 'UNKNOWN');
  });

  it('maps SpeechSynthesis error codes clearly', () => {
    assert.match(mapSpeechSynthesisError('audio-busy'), /busy/i);
    assert.match(mapSpeechSynthesisError('audio-hardware'), /output device/i);
    assert.match(mapSpeechSynthesisError('voice-unavailable'), /voice/i);
    assert.match(mapSpeechSynthesisError('not-allowed'), /blocked/i);
    assert.match(mapSpeechSynthesisError('synthesis-unavailable'), /unavailable/i);
  });

  it('merges transcribed speech cleanly with existing draft text', () => {
    assert.equal(mergeTranscriptIntoDraft('', 'Explain Snell law'), 'Explain Snell law');
    assert.equal(
      mergeTranscriptIntoDraft('Context:', 'Explain Snell law'),
      'Context: Explain Snell law'
    );
    assert.equal(
      mergeTranscriptIntoDraft('Context:\n', 'Explain Snell law'),
      'Context:\nExplain Snell law'
    );
    assert.equal(mergeTranscriptIntoDraft('Keep me', '   '), 'Keep me');
  });
});
