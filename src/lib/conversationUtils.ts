import type { AssistantResponsePayload, ChatMessage, ProviderId } from '../services/ai';
import type { Conversation } from '../types/audio';

export function deriveConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'Untitled inquiry';
  }
  if (cleaned.length <= 46) {
    return cleaned;
  }
  return `${cleaned.slice(0, 46).trimEnd()}…`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function formatShortDate(isoString: string, referenceDate: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  if (diffDays > 1 && diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function filterConversations(conversations: readonly Conversation[], query: string): Conversation[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...conversations];
  }

  return conversations.filter((conversation) => {
    if (conversation.title.toLowerCase().includes(normalized)) {
      return true;
    }
    return conversation.messages.some(
      (msg) =>
        msg.text.toLowerCase().includes(normalized) ||
        msg.response?.summary.toLowerCase().includes(normalized) ||
        msg.response?.headline.toLowerCase().includes(normalized)
    );
  });
}

export function createUserMessage(
  id: string,
  text: string,
  providerId: ProviderId,
  createdAt: string,
  attachments?: ChatMessage['attachments']
): ChatMessage {
  return {
    id,
    role: 'user',
    text: text.trim(),
    providerId,
    createdAt,
    ...(attachments && attachments.length > 0 ? { attachments: [...attachments] } : {}),
  };
}

export function createLoadingAssistantMessage(
  id: string,
  providerId: ProviderId,
  createdAt: string
): ChatMessage {
  return {
    id,
    role: 'assistant',
    text: 'Preparing demonstration response…',
    providerId,
    createdAt,
    isSample: true,
    status: 'loading',
  };
}

export function createSampleAssistantMessage(
  id: string,
  payload: AssistantResponsePayload,
  providerId: ProviderId,
  createdAt: string
): ChatMessage {
  return {
    id,
    role: 'assistant',
    text: payload.headline,
    providerId,
    createdAt,
    isSample: true,
    status: 'ready',
    response: payload,
  };
}

export function replaceAssistantMessage(
  conversations: readonly Conversation[],
  conversationId: string,
  messageId: string,
  nextMessage: ChatMessage
): Conversation[] {
  return conversations.map((conversation) => {
    if (conversation.id !== conversationId) {
      return conversation;
    }
    return {
      ...conversation,
      updatedAt: nextMessage.createdAt,
      messages: conversation.messages.map((msg) => (msg.id === messageId ? nextMessage : msg)),
    };
  });
}

export function appendExchangeToConversations(
  conversations: readonly Conversation[],
  options: {
    activeConversationId: string | null;
    newConversationId: string;
    userMessage: ChatMessage;
    assistantMessage: ChatMessage;
    providerId: ProviderId;
    timestamp: string;
  }
): { conversations: Conversation[]; activeId: string } {
  const { activeConversationId, newConversationId, userMessage, assistantMessage, providerId, timestamp } =
    options;

  if (activeConversationId) {
    const existingIndex = conversations.findIndex((c) => c.id === activeConversationId);
    if (existingIndex !== -1 && conversations[existingIndex].providerId === providerId) {
      const existing = conversations[existingIndex];
      const updated: Conversation = {
        ...existing,
        updatedAt: timestamp,
        messages: [...existing.messages, userMessage, assistantMessage],
      };
      const rest = conversations.filter((c) => c.id !== activeConversationId);
      return {
        conversations: [updated, ...rest],
        activeId: updated.id,
      };
    }
  }

  const created: Conversation = {
    id: newConversationId,
    title: deriveConversationTitle(userMessage.text),
    providerId,
    updatedAt: timestamp,
    messages: [userMessage, assistantMessage],
  };

  return {
    conversations: [created, ...conversations],
    activeId: created.id,
  };
}

export function shouldStartNewConversationForProvider(
  conversation: Conversation | null,
  selectedProviderId: ProviderId
): boolean {
  if (!conversation || conversation.messages.length === 0) {
    return false;
  }
  return conversation.providerId !== selectedProviderId;
}

export function getLatestAssistantMessage(conversation: Conversation | null): ChatMessage | null {
  if (!conversation) {
    return null;
  }
  for (let i = conversation.messages.length - 1; i >= 0; i -= 1) {
    if (conversation.messages[i].role === 'assistant' && conversation.messages[i].response) {
      return conversation.messages[i];
    }
  }
  return null;
}
