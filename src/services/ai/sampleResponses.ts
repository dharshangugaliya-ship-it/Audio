import type { AssistantResponsePayload, SampleConversationSeed } from './types';

export interface PromptStarter {
  id: string;
  label: string;
  prompt: string;
}

export const STARTER_PROMPTS: readonly PromptStarter[] = [
  {
    id: 'architecture-silence',
    label: 'Quiet architecture',
    prompt: 'What design principles make a physical room feel calm without feeling empty?',
  },
  {
    id: 'brief-summary',
    label: 'Editorial writing',
    prompt: 'How do I turn a dense five-page memo into a clear one-page executive brief?',
  },
  {
    id: 'decision-framework',
    label: 'Product focus',
    prompt: 'Outline a simple framework for deciding which features to leave out of a v1 product.',
  },
];

export const SAMPLE_LIBRARY: { keywords: string[]; payload: AssistantResponsePayload }[] = [
  {
    keywords: ['room', 'calm', 'architecture', 'empty', 'space', 'minimal', 'interior', 'light'],
    payload: {
      headline: 'Calmness comes from proportion, light, and material honesty rather than absence.',
      summary:
        'A room feels quiet yet inhabited when visual noise is replaced by controlled natural light, tactile natural materials, consistent sightlines, and deliberate negative space around a few well-proportioned objects.',
      fullSections: [
        {
          heading: 'Control contrast before removing objects',
          body: 'Spaces rarely feel hectic because of object count alone; they feel hectic because too many surfaces compete at the same visual volume. Narrowing the palette to three related values—such as warm plaster, unbleached stone, and muted timber—allows the eye to rest while preserving depth.',
        },
        {
          heading: 'Treat light as a structural material',
          body: 'Soft, indirect daylight across matte textures produces subtle gradients throughout the day. Avoiding glossy finishes and harsh overhead glare keeps edges gentle and anchors the room to time.',
        },
        {
          heading: 'Anchor silence with tactile weight',
          body: 'Minimalism feels cold only when surfaces lack warmth or acoustic absorption. Heavy linen, brushed wool, oiled oak, and lime plaster soften sound reflection and introduce quiet human presence without decorative clutter.',
        },
      ],
      audioDurationSeconds: 98,
      note: 'Demonstration data · Sample response',
    },
  },
  {
    keywords: ['memo', 'brief', 'write', 'writing', 'summary', 'executive', 'edit', 'editorial'],
    payload: {
      headline: 'Lead with the decision, then retain only the evidence required to defend it.',
      summary:
        'Converting a five-page memo into a single page means inverting its chronology: place the recommendation and core trade-off in the opening three sentences, condense supporting facts into three brief points, and move raw background material out of sight.',
      fullSections: [
        {
          heading: 'Open with the answer, not the journey',
          body: 'Long memos often mirror how the author investigated a problem rather than how a reader needs to decide. Replace introductory preamble with one direct thesis stating what should happen, by when, and why it matters now.',
        },
        {
          heading: 'Group evidence under clear claims',
          body: 'Instead of summarizing each source separately, organize facts into two or three short sections whose headings express conclusions. A busy reader should grasp the entire argument by scanning headings alone.',
        },
        {
          heading: 'Name the single biggest uncertainty',
          body: 'Credible briefs save space by cutting hedging language and stating the principal risk directly—along with the concrete condition that would change the recommendation.',
        },
      ],
      audioDurationSeconds: 84,
      note: 'Demonstration data · Sample response',
    },
  },
  {
    keywords: ['feature', 'product', 'v1', 'scope', 'roadmap', 'focus', 'framework', 'decide', 'omit'],
    payload: {
      headline: 'Build one complete, reliable promise and defer everything adjacent to it.',
      summary:
        'To decide what stays out of a first release, test every candidate feature against three filters: whether the core workflow breaks without it, whether early users can understand the product without it, and whether it adds irreversible maintenance burden.',
      fullSections: [
        {
          heading: 'Protect the primary loop',
          body: 'Every first release succeeds or fails on one repeated habit. Map the shortest path from opening the tool to completing that core moment, and treat any addition that interrupts or branches that path as a candidate for Phase 2.',
        },
        {
          heading: 'Distinguish polish from breadth',
          body: 'Cutting features does not mean shipping a rough artifact. Restraint frees time to refine typography, latency, edge states, and ergonomics on the narrow surface that remains.',
        },
        {
          heading: 'Write an explicit "not yet" list',
          body: 'Document deferred features beside the reason each waits. Making exclusions visible prevents accidental drift and communicates calm confidence to collaborators and users alike.',
        },
      ],
      audioDurationSeconds: 92,
      note: 'Demonstration data · Sample response',
    },
  },
  {
    keywords: ['reading', 'note', 'notes', 'study', 'research', 'book', 'learn', 'focus'],
    payload: {
      headline: 'Capture fewer passages, and rewrite each one in a sentence of your own.',
      summary:
        'Research notes remain useful when treated as a small index of original observations rather than a mirror of everything highlighted. Keep one brief summary sentence per source, paired with the exact question it helps you answer.',
      fullSections: [
        {
          heading: 'Separate archiving from thinking',
          body: 'Store full transcripts and PDFs in a quiet reference folder. Keep your active notes surface reserved strictly for short interpretations written after stepping away from the text.',
        },
        {
          heading: 'Index by question instead of topic',
          body: 'Filing notes under broad subjects turns them into a drawer you rarely open. Grouping observations around concrete open questions brings relevant context back at the moment you write or build.',
        },
      ],
      audioDurationSeconds: 76,
      note: 'Demonstration data · Sample response',
    },
  },
  {
    keywords: [
      'math',
      'formula',
      'equation',
      'bayesian',
      'bayes',
      'probability',
      'algorithm',
      'complexity',
      'big o',
      'quicksort',
      'binary search',
      'technical',
    ],
    payload: {
      headline: 'Binary search halves the remaining search space on each comparison for O(log n) lookup time.',
      summary:
        'When an array is sorted, binary search compares the target against the midpoint and discards half of the candidates every step. This reduces worst-case lookup time from O(n) to O(log₂ n) while using O(1) extra space iteratively.',
      rawText: `Binary search finds a target value in a sorted array in logarithmic time by halving the search interval on each step.

## Core Complexity Formulas
Worst-case time complexity is T(n) = T(n / 2) + O(1), which resolves to O(log₂ n) comparisons. Space complexity is O(1) for the iterative form and O(log₂ n) for the recursive call stack.

## Step-by-step Algorithm
1. Initialize low = 0 and high = n - 1 covering the sorted array bounds.
2. Compute mid = low + Math.floor((high - low) / 2) to prevent integer overflow.
3. If arr[mid] === target, return mid immediately.
4. If arr[mid] < target, move low = mid + 1; otherwise move high = mid - 1.
5. Repeat while low <= high; if the loop exits, return -1 because the target is absent.

## Worked Example
For example, searching for target = 23 in [4, 9, 15, 23, 38, 52, 71] checks index 3 (value 23) on the very first comparison. In a worst-case 1,000,000-element sorted array, binary search takes at most 20 comparisons compared to up to 1,000,000 for linear scan.

## Limitations & Uncertainty
Binary search requires strictly sorted input and random access; maintaining sorted order during frequent inserts may degrade overall throughput depending on workload distribution, and real-world latency also depends on CPU cache locality.`,
      fullSections: [
        {
          heading: 'Core Complexity Formulas',
          body: 'Worst-case time complexity is T(n) = T(n / 2) + O(1), which resolves to O(log₂ n) comparisons. Space complexity is O(1) for the iterative form and O(log₂ n) for the recursive call stack.',
        },
        {
          heading: 'Step-by-step Algorithm',
          body: '1. Initialize low = 0 and high = n - 1 covering the sorted array bounds.\n2. Compute mid = low + Math.floor((high - low) / 2) to prevent integer overflow.\n3. If arr[mid] === target, return mid immediately.\n4. If arr[mid] < target, move low = mid + 1; otherwise move high = mid - 1.\n5. Repeat while low <= high; if the loop exits, return -1 because the target is absent.',
        },
        {
          heading: 'Worked Example',
          body: 'For example, searching for target = 23 in [4, 9, 15, 23, 38, 52, 71] checks index 3 (value 23) on the very first comparison. In a worst-case 1,000,000-element sorted array, binary search takes at most 20 comparisons compared to up to 1,000,000 for linear scan.',
        },
        {
          heading: 'Limitations & Uncertainty',
          body: 'Binary search requires strictly sorted input and random access; maintaining sorted order during frequent inserts may degrade overall throughput depending on workload distribution, and real-world latency also depends on CPU cache locality.',
        },
      ],
      audioDurationSeconds: 112,
      note: 'Demonstration data · Sample response',
    },
  },
];

export const INITIAL_CONVERSATIONS: readonly SampleConversationSeed[] = [
  {
    id: 'conv-quiet-software',
    title: 'Design principles for calm software',
    providerId: 'anthropic',
    updatedAt: '2026-12-19T09:42:00.000Z',
    messages: [
      {
        id: 'msg-qs-1',
        role: 'user',
        createdAt: '2026-12-19T09:40:00.000Z',
        providerId: 'anthropic',
        text: 'What distinguishes a calm desktop tool from one that merely looks sparse?',
      },
      {
        id: 'msg-qs-2',
        role: 'assistant',
        createdAt: '2026-12-19T09:41:00.000Z',
        providerId: 'anthropic',
        text: 'Calm software hides unnecessary noise while keeping essential actions legible and predictable.',
        isSample: true,
        response: {
          headline: 'Restraint works only when hierarchy remains effortless to read.',
          summary:
            'A sparse interface hides controls and forces users to guess. A calm desktop tool presents a clear reading order, stable spatial landmarks, restrained typography, and immediate access to the single action that matters right now.',
          fullSections: [
            {
              heading: 'Predictable spatial memory',
              body: 'When navigation, input, and reading columns stay anchored in consistent positions, hands and eyes stop searching. Quiet tools respect muscle memory rather than rearranging themselves around novelty.',
            },
            {
              heading: 'Typography as primary structure',
              body: 'Before adding boxes, badges, or background tints, establish separation through scale, line height, and generous whitespace. A thin hairline rule often clarifies structure better than an enclosed card.',
            },
            {
              heading: 'Honest silence between tasks',
              body: 'Avoid uninvited prompts, pulsing indicators, and decorative status streams. Desktop instruments earn trust by remaining composed until asked to respond.',
            },
          ],
          audioDurationSeconds: 104,
          note: 'Demonstration data · Sample response',
        },
      },
    ],
  },
  {
    id: 'conv-editorial-brief',
    title: 'Condensing a five-page memo',
    providerId: 'openai',
    updatedAt: '2026-12-18T16:15:00.000Z',
    messages: [
      {
        id: 'msg-eb-1',
        role: 'user',
        createdAt: '2026-12-18T16:14:00.000Z',
        providerId: 'openai',
        text: 'How do I turn a dense five-page memo into a clear one-page executive brief?',
      },
      {
        id: 'msg-eb-2',
        role: 'assistant',
        createdAt: '2026-12-18T16:15:00.000Z',
        providerId: 'openai',
        text: 'Lead with the decision, then retain only the evidence required to defend it.',
        isSample: true,
        response: SAMPLE_LIBRARY[1].payload,
      },
    ],
  },
  {
    id: 'conv-reading-notes',
    title: 'Structuring long-form research notes',
    providerId: 'google',
    updatedAt: '2026-12-16T11:28:00.000Z',
    messages: [
      {
        id: 'msg-rn-1',
        role: 'user',
        createdAt: '2026-12-16T11:27:00.000Z',
        providerId: 'google',
        text: 'How should I organize reading notes so they stay genuinely useful a year later?',
      },
      {
        id: 'msg-rn-2',
        role: 'assistant',
        createdAt: '2026-12-16T11:28:00.000Z',
        providerId: 'google',
        text: 'Capture fewer passages, and rewrite each one in a sentence of your own.',
        isSample: true,
        response: SAMPLE_LIBRARY[3].payload,
      },
    ],
  },
];
