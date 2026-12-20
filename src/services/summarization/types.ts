export type SummaryMode = 'short' | 'detailed' | 'simplify' | 'examples' | 'takeaways';

export interface SummaryModeOption {
  id: SummaryMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const SUMMARY_MODE_OPTIONS: readonly SummaryModeOption[] = [
  {
    id: 'short',
    label: 'Short summary',
    shortLabel: 'Short summary',
    description: 'Concise overview with only essential points.',
  },
  {
    id: 'detailed',
    label: 'Detailed summary',
    shortLabel: 'Detailed summary',
    description: 'Comprehensive structure preserving depth and nuances.',
  },
  {
    id: 'simplify',
    label: 'Simplify',
    shortLabel: 'Simplify',
    description: 'Plain-language wording without losing factual precision.',
  },
  {
    id: 'examples',
    label: 'Explain with examples',
    shortLabel: 'Explain with examples',
    description: 'Highlights practical cases and worked examples from the response.',
  },
  {
    id: 'takeaways',
    label: 'Key takeaways',
    shortLabel: 'Key takeaways',
    description: 'Distilled conclusions, rules, and formulas to remember.',
  },
];

export interface SummaryExample {
  label: string;
  content: string;
}

export interface StructuredSummary {
  mode: SummaryMode;
  title: string;
  overview: string;
  importantPoints: string[];
  steps?: string[];
  examples?: SummaryExample[];
  takeaway?: string;
  uncertaintyNote?: string;
  engine: 'openai' | 'anthropic' | 'xai' | 'google' | 'local';
  model?: string;
  generatedAt: string;
  estimatedDurationSeconds: number;
  sourceWordCount: number;
  note: string;
}

export interface SummarizeRequestPayload {
  question?: string;
  originalResponse: string;
  mode: SummaryMode;
  responseOrigin?: 'openai' | 'anthropic' | 'xai' | 'google' | 'sample';
}
