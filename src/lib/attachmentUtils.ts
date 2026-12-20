import { isLiveProviderId, type ChatMessage, type ProviderId } from '../services/ai';
import type { AttachmentMeta } from '../types/audio';

export interface FileLike {
  name: string;
  size: number;
  type: string;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.md'] as const;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB UI preview cap

export function isSupportedAttachment(file: FileLike): boolean {
  const lowerName = file.name.trim().toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (hasAllowedExt) {
    return true;
  }
  return ALLOWED_MIME_TYPES.has(file.type.toLowerCase());
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe < 1024) {
    return `${safe} B`;
  }
  if (safe < 1024 * 1024) {
    return `${(safe / 1024).toFixed(safe < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export interface AttachmentValidationResult {
  accepted: AttachmentMeta[];
  rejectedNames: string[];
  oversizedNames: string[];
}

export function validateAttachmentFiles(
  files: readonly FileLike[],
  existing: readonly AttachmentMeta[] = [],
  makeId: (index: number, name: string) => string = (index, name) => `att-${index}-${name}`
): AttachmentValidationResult {
  const existingKeys = new Set(existing.map((item) => `${item.name.toLowerCase()}::${item.sizeBytes}`));
  const accepted: AttachmentMeta[] = [];
  const rejectedNames: string[] = [];
  const oversizedNames: string[] = [];

  files.forEach((file, index) => {
    if (!isSupportedAttachment(file)) {
      rejectedNames.push(file.name);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      oversizedNames.push(file.name);
      return;
    }
    const key = `${file.name.toLowerCase()}::${file.size}`;
    if (existingKeys.has(key)) {
      return;
    }
    existingKeys.add(key);
    accepted.push({
      id: makeId(index, file.name),
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain'),
    });
  });

  return { accepted, rejectedNames, oversizedNames };
}

export function formatAnswerForClipboard(message: ChatMessage): string {
  const response = message.response;
  if (!response) {
    return message.text;
  }

  if (isLiveProviderId(response.origin) && response.rawText) {
    const vendorLabel =
      response.origin === 'anthropic'
        ? 'Anthropic'
        : response.origin === 'xai'
          ? 'xAI'
          : response.origin === 'google'
            ? 'Google'
            : 'OpenAI';
    const modelLabel = response.model ? ` · ${response.model}` : '';
    return `${response.rawText}\n\n[${vendorLabel} live response${modelLabel} — AUDIO]`;
  }

  const lines: string[] = [
    response.headline,
    '',
    response.summary,
  ];

  for (const section of response.fullSections) {
    lines.push('');
    if (section.heading) {
      lines.push(section.heading);
    }
    lines.push(section.body);
  }

  lines.push('');
  lines.push('[Demonstration data — sample response from AUDIO Phase 2]');
  return lines.join('\n');
}

export function toggleSavedId(savedIds: readonly string[], id: string): string[] {
  if (savedIds.includes(id)) {
    return savedIds.filter((item) => item !== id);
  }
  return [id, ...savedIds];
}

export function sanitizeProviderId(value: unknown, fallback: ProviderId): ProviderId {
  if (
    value === 'anthropic' ||
    value === 'openai' ||
    value === 'xai' ||
    value === 'google' ||
    value === 'local'
  ) {
    return value;
  }
  return fallback;
}
