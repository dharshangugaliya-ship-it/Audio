export type SummaryMode = 'short' | 'detailed' | 'simplify' | 'examples' | 'takeaways';

export const SUMMARY_MODES: readonly SummaryMode[] = [
  'short',
  'detailed',
  'simplify',
  'examples',
  'takeaways',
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
  engine: 'openai' | 'local';
  model?: string;
  generatedAt: string;
  estimatedDurationSeconds: number;
  sourceWordCount: number;
  note: string;
}

export interface SummarizeInput {
  question?: string;
  originalResponse: string;
  mode: SummaryMode;
  responseOrigin?: 'openai' | 'sample';
  forceEngine?: 'auto' | 'local' | 'openai';
}

export function isSummaryMode(value: unknown): value is SummaryMode {
  return (
    value === 'short' ||
    value === 'detailed' ||
    value === 'simplify' ||
    value === 'examples' ||
    value === 'takeaways'
  );
}
