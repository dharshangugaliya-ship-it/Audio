import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLocalStructuredSummary } from './localSummarizer.ts';
import { parseModelStructuredSummary } from './summarizationParser.ts';

test('short answer stays concise without forced padding or invented steps', () => {
  const original = 'The HTTP 429 status code means the client sent too many requests in a given amount of time.';
  const summary = generateLocalStructuredSummary({
    question: 'What is HTTP 429?',
    originalResponse: original,
    mode: 'short',
    responseOrigin: 'openai',
  });

  assert.equal(summary.mode, 'short');
  assert.equal(summary.engine, 'local');
  assert.ok(summary.title.length > 0);
  assert.ok(summary.overview.includes('429'));
  assert.equal(summary.importantPoints.length, 0);
  assert.equal(summary.steps, undefined);
  assert.equal(summary.examples, undefined);
  assert.equal(summary.takeaway, undefined);
});

test('long multi-section answer adapts structure across detailed and takeaways modes', () => {
  const original = `Calm software reduces cognitive friction by aligning visual hierarchy with task urgency.

## Spatial Stability
Consistent landmark placement allows users to rely on muscle memory instead of re-reading navigation on every visit.

## Typographic Separation
Generous whitespace and clear serif-versus-sans contrast replace cluttered boxes and colored badges.

## Restrained Notification Policy
Silent surfaces wait calmly for user intent and surface errors only when action is genuinely required.

Ultimately, restraint succeeds only when essential controls stay legible and immediate.`;

  const detailed = generateLocalStructuredSummary({
    question: 'What makes desktop software feel calm?',
    originalResponse: original,
    mode: 'detailed',
    responseOrigin: 'sample',
  });
  assert.ok(detailed.importantPoints.length >= 3);
  assert.ok(detailed.takeaway?.includes('restraint succeeds'));

  const takeaways = generateLocalStructuredSummary({
    question: 'What makes desktop software feel calm?',
    originalResponse: original,
    mode: 'takeaways',
    responseOrigin: 'sample',
  });
  assert.equal(takeaways.mode, 'takeaways');
  assert.ok(takeaways.importantPoints.length >= 2);
});

test('mathematical answer preserves exact formulas, numbers, steps, examples, and uncertainty', () => {
  const original = `Binary search locates a target in a sorted array in logarithmic time.

## Complexity Formulas
Worst-case time complexity is T(n) = T(n / 2) + O(1), yielding O(log₂ n) comparisons. Iterative space complexity is O(1).

## Procedure
1. Set low = 0 and high = n - 1.
2. Compute mid = low + Math.floor((high - low) / 2).
3. Compare arr[mid] === target and narrow the bounds.
4. Repeat while low <= high, or return -1 if absent.

## Worked Example
For example, searching 1,000,000 sorted items requires at most 20 comparisons.

## Caveat
Real-world latency may vary depending on CPU cache locality and insert frequency.`;

  const detailed = generateLocalStructuredSummary({
    question: 'Explain binary search mathematically',
    originalResponse: original,
    mode: 'detailed',
    responseOrigin: 'openai',
  });

  const combined = [
    detailed.title,
    detailed.overview,
    ...detailed.importantPoints,
    ...(detailed.steps ?? []),
  ].join('\n');

  assert.ok(combined.includes('T(n) = T(n / 2) + O(1)'), 'Formula must be preserved verbatim');
  assert.ok(combined.includes('O(log₂ n)'), 'Complexity notation must be preserved');
  assert.ok(detailed.steps && detailed.steps.length === 4, 'Numbered procedure becomes steps');
  assert.ok(detailed.examples && detailed.examples.length >= 1, 'Example extracted verbatim');
  assert.ok(
    detailed.examples[0].content.includes('1,000,000') &&
      detailed.examples[0].content.includes('20'),
    'Exact numbers in example preserved'
  );
  assert.ok(
    detailed.uncertaintyNote && /may vary|depending/i.test(detailed.uncertaintyNote),
    'Uncertainty preserved'
  );
});

test('technical explanation with code block extracts code example verbatim', () => {
  const original = `Use AbortController to cancel stale fetch requests safely.

\`\`\`ts
const controller = new AbortController();
await fetch('/api/search', { signal: controller.signal });
\`\`\`

When a newer query arrives, call \`controller.abort()\` so out-of-order responses do not overwrite fresher state.`;

  const examplesMode = generateLocalStructuredSummary({
    question: 'How do I cancel stale fetch calls?',
    originalResponse: original,
    mode: 'examples',
    responseOrigin: 'openai',
  });

  assert.ok(examplesMode.examples && examplesMode.examples.length === 1);
  assert.equal(examplesMode.examples[0].label, 'Code example (ts)');
  assert.ok(examplesMode.examples[0].content.includes('new AbortController()'));
});

test('examples mode honestly reports absence of examples instead of inventing facts', () => {
  const original =
    'Entropy measures the dispersal of energy in an isolated thermodynamic system. In reversible processes, total entropy remains constant.';

  const result = generateLocalStructuredSummary({
    question: 'Define entropy',
    originalResponse: original,
    mode: 'examples',
    responseOrigin: 'openai',
  });

  assert.equal(result.examples, undefined);
  assert.ok(result.overview.toLowerCase().includes('does not contain explicit examples'));
});

test('parseModelStructuredSummary parses fenced JSON, deduplicates points, and omits empty optional fields', () => {
  const rawJson = `\`\`\`json
{
  "title": "Energy-mass equivalence",
  "overview": "Rest energy equals mass multiplied by the speed of light squared.",
  "importantPoints": [
    "Formula: E = mc^2",
    "Formula: E = mc^2",
    "Applies to objects at rest."
  ],
  "steps": [],
  "examples": [],
  "takeaway": "Rest energy equals mass multiplied by the speed of light squared.",
  "uncertaintyNote": "Relativistic corrections apply when velocity approaches c."
}
\`\`\``;

  const parsed = parseModelStructuredSummary({
    rawJson,
    mode: 'short',
    originalResponse: 'E = mc^2 expresses rest energy for mass m at rest.',
    model: 'gpt-4o-mini',
  });

  assert.ok(parsed);
  assert.equal(parsed.engine, 'openai');
  assert.equal(parsed.model, 'gpt-4o-mini');
  assert.equal(parsed.importantPoints.length, 2, 'Duplicate bullet removed');
  assert.equal(parsed.steps, undefined, 'Empty steps omitted');
  assert.equal(parsed.examples, undefined, 'Empty examples omitted');
  assert.equal(parsed.takeaway, undefined, 'Takeaway duplicating overview omitted');
  assert.ok(parsed.uncertaintyNote?.includes('Relativistic'));
});

test('parseModelStructuredSummary returns null on malformed JSON', () => {
  const parsed = parseModelStructuredSummary({
    rawJson: 'not valid json at all',
    mode: 'short',
    originalResponse: 'Source text.',
    model: 'gpt-4o-mini',
  });
  assert.equal(parsed, null);
});
