import { useCallback, useEffect, useRef, useState } from 'react';
import { CompactAssistant } from './components/CompactAssistant';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { ExpandedAssistant } from './components/ExpandedAssistant';
import { MinimizedBar } from './components/MinimizedBar';
import { SettingsModal } from './components/SettingsModal';
import { useDraggableCompactPanel, useDraggableMinimizedBar } from './hooks/useDraggablePanel';
import {
  sanitizeProviderId,
  toggleSavedId,
  validateAttachmentFiles,
} from './lib/attachmentUtils';
import {
  appendExchangeToConversations,
  createLoadingAssistantMessage,
  createSampleAssistantMessage,
  createUserMessage,
  replaceAssistantMessage,
} from './lib/conversationUtils';
import {
  getOriginalResponseText,
  updateMessageSummaryCache,
} from './lib/summaryUtils';
import {
  DEFAULT_PROVIDER_ID,
  INITIAL_CONVERSATIONS,
  OpenAIClientError,
  fetchOpenAIStatus,
  sampleAdapter,
  sendOpenAIConversation,
  type ChatMessage,
  type ConversationTurnInput,
  type OpenAIProviderStatus,
  type ProviderId,
} from './services/ai';
import {
  SummarizationClientError,
  requestStructuredSummary,
  type SummaryMode,
} from './services/summarization';
import {
  PLAYBACK_SPEED_OPTIONS,
  type AssistantViewMode,
  type AttachmentMeta,
  type Conversation,
  type InlineNotice,
  type PlaybackSpeed,
  type UserPreferences,
} from './types/audio';

const PREFERENCES_STORAGE_KEY = 'audio_phase2_preferences';
const CONVERSATIONS_STORAGE_KEY = 'audio_phase2_conversations';
const SAVED_STORAGE_KEY = 'audio_phase2_saved_answers';
const SAVED_ORIGINALS_STORAGE_KEY = 'audio_phase4_saved_originals';

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'warm',
  readingScale: 'standard',
  defaultAnswerView: 'summary',
  autoSpeech: false,
  readingSpeed: '1.0×',
  defaultProviderId: DEFAULT_PROVIDER_ID,
};

const DEFAULT_OPENAI_STATUS: OpenAIProviderStatus = {
  providerId: 'openai',
  configured: false,
  source: 'none',
  maskedHint: null,
  model: 'gpt-4o-mini',
  validatedAt: null,
};

function sanitizeSpeed(value: unknown): PlaybackSpeed {
  return PLAYBACK_SPEED_OPTIONS.includes(value as PlaybackSpeed)
    ? (value as PlaybackSpeed)
    : '1.0×';
}

function loadInitialPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PREFERENCES;
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'warm',
      readingScale: parsed.readingScale === 'comfortable' ? 'comfortable' : 'standard',
      defaultAnswerView: parsed.defaultAnswerView === 'full' ? 'full' : 'summary',
      autoSpeech: Boolean(parsed.autoSpeech),
      readingSpeed: sanitizeSpeed(parsed.readingSpeed),
      defaultProviderId: sanitizeProviderId(parsed.defaultProviderId, DEFAULT_PROVIDER_ID),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function cloneInitialConversations(): Conversation[] {
  return INITIAL_CONVERSATIONS.map((seed) => ({
    id: seed.id,
    title: seed.title,
    providerId: seed.providerId,
    updatedAt: seed.updatedAt,
    messages: seed.messages.map((msg) => ({ ...msg, status: 'ready' as const })),
  }));
}

function loadInitialConversations(): Conversation[] {
  try {
    const raw = window.localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
    if (!raw) {
      return cloneInitialConversations();
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return cloneInitialConversations();
    }
    return (parsed as Conversation[]).map((conv) => ({
      ...conv,
      providerId: sanitizeProviderId(conv.providerId, DEFAULT_PROVIDER_ID),
      messages: Array.isArray(conv.messages)
        ? conv.messages.filter((msg) => msg.status !== 'loading')
        : [],
    }));
  } catch {
    return cloneInitialConversations();
  }
}

function loadInitialSavedIds(storageKey: string = SAVED_STORAGE_KEY): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function buildConversationContext(
  messages: readonly ChatMessage[],
  includeUpToMessageId?: string
): ConversationTurnInput[] {
  const turns: ConversationTurnInput[] = [];
  for (const msg of messages) {
    if (includeUpToMessageId && msg.id === includeUpToMessageId) {
      break;
    }
    if (msg.status === 'loading' || msg.status === 'error') {
      continue;
    }
    if (msg.role === 'user' && msg.text.trim()) {
      turns.push({ role: 'user', content: msg.text.trim() });
    } else if (msg.role === 'assistant') {
      const content =
        msg.response?.rawText?.trim() ||
        [msg.response?.headline, msg.response?.summary].filter(Boolean).join('\n\n') ||
        msg.text.trim();
      if (content) {
        turns.push({ role: 'assistant', content });
      }
    }
  }
  return turns;
}

let messageSequence = 1;
function nextId(prefix: string): string {
  messageSequence += 1;
  return `${prefix}-${Date.now()}-${messageSequence}`;
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadInitialPreferences);
  const [viewMode, setViewMode] = useState<AssistantViewMode>('compact');
  const [providerId, setProviderId] = useState<ProviderId>(
    () => loadInitialPreferences().defaultProviderId
  );
  const [openAIStatus, setOpenAIStatus] = useState<OpenAIProviderStatus>(DEFAULT_OPENAI_STATUS);
  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>(loadInitialConversations);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    const initial = loadInitialConversations();
    return initial[0]?.id ?? null;
  });
  const [expandedMessageIds, setExpandedMessageIds] = useState<Record<string, boolean>>({});
  const [savedMessageIds, setSavedMessageIds] = useState<string[]>(() =>
    loadInitialSavedIds(SAVED_STORAGE_KEY)
  );
  const [savedOriginalIds, setSavedOriginalIds] = useState<string[]>(() =>
    loadInitialSavedIds(SAVED_ORIGINALS_STORAGE_KEY)
  );
  const [summarizingByMessage, setSummarizingByMessage] = useState<
    Record<string, SummaryMode | undefined>
  >({});
  const [summaryErrorsByMessage, setSummaryErrorsByMessage] = useState<
    Record<string, { mode: SummaryMode; message: string } | undefined>
  >({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<InlineNotice | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const pendingTimersRef = useRef<number[]>([]);
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;

  const compactDrag = useDraggableCompactPanel(viewMode === 'compact');
  const minimizedDrag = useDraggableMinimizedBar();

  useEffect(() => {
    let active = true;
    fetchOpenAIStatus()
      .then((status) => {
        if (active) {
          setOpenAIStatus(status);
        }
      })
      .catch(() => {
        // Leave default unconfigured status cleanly if server status route is unreachable.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      pendingTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      pendingTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [preferences]);

  useEffect(() => {
    try {
      const serializable = conversations.map((conv) => ({
        ...conv,
        messages: conv.messages.filter((msg) => msg.status !== 'loading'),
      }));
      window.localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [conversations]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedMessageIds));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [savedMessageIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_ORIGINALS_STORAGE_KEY, JSON.stringify(savedOriginalIds));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [savedOriginalIds]);

  const activeConversation =
    conversations.find((item) => item.id === activeConversationId) ?? null;

  const isLoading = pendingCount > 0;

  const handleUpdatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    if (patch.defaultProviderId) {
      setProviderId(patch.defaultProviderId);
    }
  }, []);

  const runSummarizationForMessage = useCallback(
    async (options: {
      conversationId: string;
      messageId: string;
      question?: string;
      originalResponse: string;
      mode: SummaryMode;
      responseOrigin: 'openai' | 'sample';
    }) => {
      const { conversationId, messageId, question, originalResponse, mode, responseOrigin } =
        options;

      setSummarizingByMessage((prev) => ({ ...prev, [messageId]: mode }));
      setSummaryErrorsByMessage((prev) => ({ ...prev, [messageId]: undefined }));

      try {
        const structured = await requestStructuredSummary({
          question,
          originalResponse,
          mode,
          responseOrigin,
        });
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id !== conversationId) {
              return conv;
            }
            return {
              ...conv,
              messages: conv.messages.map((msg) => {
                if (msg.id !== messageId || !msg.response) {
                  return msg;
                }
                return {
                  ...msg,
                  response: updateMessageSummaryCache(msg.response, structured),
                };
              }),
            };
          })
        );
      } catch (error) {
        const message =
          error instanceof SummarizationClientError
            ? error.message
            : 'Unable to structure this summary right now. Please retry.';
        setSummaryErrorsByMessage((prev) => ({
          ...prev,
          [messageId]: { mode, message },
        }));
      } finally {
        setSummarizingByMessage((prev) => {
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
      }
    },
    []
  );

  const handleRequestSummaryMode = useCallback(
    (messageId: string, mode: SummaryMode) => {
      const conv = conversationsRef.current.find((item) =>
        item.messages.some((msg) => msg.id === messageId)
      );
      if (!conv) {
        return;
      }
      const msgIndex = conv.messages.findIndex((msg) => msg.id === messageId);
      const targetMsg = conv.messages[msgIndex];
      if (!targetMsg?.response) {
        return;
      }

      // Cost & performance: return cached summary immediately with zero extra API calls.
      const cached = targetMsg.response.summaries?.[mode];
      if (cached) {
        setSummaryErrorsByMessage((prev) => ({ ...prev, [messageId]: undefined }));
        setConversations((prev) =>
          prev.map((item) => {
            if (item.id !== conv.id) {
              return item;
            }
            return {
              ...item,
              messages: item.messages.map((msg) =>
                msg.id === messageId && msg.response
                  ? {
                      ...msg,
                      response: { ...msg.response, activeSummaryMode: mode },
                    }
                  : msg
              ),
            };
          })
        );
        return;
      }

      const precedingUser = msgIndex > 0 ? conv.messages[msgIndex - 1] : null;
      const question = precedingUser?.role === 'user' ? precedingUser.text : conv.title;
      const originalResponse = getOriginalResponseText(targetMsg.response);
      if (!originalResponse) {
        return;
      }

      void runSummarizationForMessage({
        conversationId: conv.id,
        messageId,
        question,
        originalResponse,
        mode,
        responseOrigin: targetMsg.response.origin === 'openai' ? 'openai' : 'sample',
      });
    },
    [runSummarizationForMessage]
  );

  const resolveSampleResponse = useCallback(
    (options: {
      conversationId: string;
      assistantMessageId: string;
      prompt: string;
      requestProviderId: ProviderId;
    }) => {
      const { conversationId, assistantMessageId, prompt, requestProviderId } = options;
      setPendingCount((prev) => prev + 1);

      const timerId = window.setTimeout(() => {
        pendingTimersRef.current = pendingTimersRef.current.filter((id) => id !== timerId);
        const resolvedAt = new Date().toISOString();

        try {
          const payload = sampleAdapter.generateResponse({
            prompt,
            providerId: requestProviderId,
            conversationId,
          });
          const preservedRaw = getOriginalResponseText(payload);
          const readyMessage = createSampleAssistantMessage(
            assistantMessageId,
            { ...payload, origin: 'sample', rawText: preservedRaw },
            requestProviderId,
            resolvedAt
          );
          setConversations((prev) =>
            replaceAssistantMessage(prev, conversationId, assistantMessageId, readyMessage)
          );
          if (preferences.defaultAnswerView === 'full') {
            setExpandedMessageIds((prev) => ({ ...prev, [assistantMessageId]: true }));
          }
          // Pipeline: Original response -> Summarization engine -> Structured answer
          void runSummarizationForMessage({
            conversationId,
            messageId: assistantMessageId,
            question: prompt,
            originalResponse: preservedRaw,
            mode: 'short',
            responseOrigin: 'sample',
          });
        } catch {
          setConversations((prev) =>
            replaceAssistantMessage(prev, conversationId, assistantMessageId, {
              id: assistantMessageId,
              role: 'assistant',
              text: 'Unable to prepare sample response.',
              providerId: requestProviderId,
              createdAt: resolvedAt,
              isSample: true,
              status: 'error',
              errorCode: 'SERVER_ERROR',
              errorMessage:
                'The local demonstration adapter encountered an unexpected error. Please retry.',
            })
          );
        } finally {
          setPendingCount((prev) => Math.max(0, prev - 1));
        }
      }, 480);

      pendingTimersRef.current.push(timerId);
    },
    [preferences.defaultAnswerView, runSummarizationForMessage]
  );

  const resolveOpenAIResponse = useCallback(
    async (options: {
      conversationId: string;
      assistantMessageId: string;
      contextTurns: ConversationTurnInput[];
    }) => {
      const { conversationId, assistantMessageId, contextTurns } = options;
      setPendingCount((prev) => prev + 1);

      try {
        const payload = await sendOpenAIConversation(contextTurns);
        const resolvedAt = new Date().toISOString();
        const readyMessage: ChatMessage = {
          id: assistantMessageId,
          role: 'assistant',
          text: payload.headline,
          providerId: 'openai',
          createdAt: resolvedAt,
          isSample: false,
          status: 'ready',
          response: { ...payload, origin: 'openai' },
        };
        setConversations((prev) =>
          replaceAssistantMessage(prev, conversationId, assistantMessageId, readyMessage)
        );
        if (preferences.defaultAnswerView === 'full') {
          setExpandedMessageIds((prev) => ({ ...prev, [assistantMessageId]: true }));
        }
        const latestUserTurn = [...contextTurns].reverse().find((t) => t.role === 'user')?.content;
        const originalText = getOriginalResponseText(payload);
        if (originalText) {
          // Pipeline: OpenAI original response -> Summarization engine -> Structured answer
          void runSummarizationForMessage({
            conversationId,
            messageId: assistantMessageId,
            question: latestUserTurn,
            originalResponse: originalText,
            mode: 'short',
            responseOrigin: 'openai',
          });
        }
      } catch (error) {
        const resolvedAt = new Date().toISOString();
        const message =
          error instanceof OpenAIClientError
            ? error.message
            : 'An unexpected error occurred while contacting OpenAI. Please retry.';
        const code = error instanceof OpenAIClientError ? error.code : 'SERVER_ERROR';

        setConversations((prev) =>
          replaceAssistantMessage(prev, conversationId, assistantMessageId, {
            id: assistantMessageId,
            role: 'assistant',
            text: message,
            providerId: 'openai',
            createdAt: resolvedAt,
            isSample: false,
            status: 'error',
            errorCode: code,
            errorMessage: message,
          })
        );
      } finally {
        setPendingCount((prev) => Math.max(0, prev - 1));
      }
    },
    [preferences.defaultAnswerView, runSummarizationForMessage]
  );

  const handleSubmitPrompt = useCallback(
    (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt) {
        setNotice({
          kind: 'validation',
          title: 'Enter a question first',
          detail: 'Blank inquiries cannot be submitted.',
        });
        return;
      }

      const timestamp = new Date().toISOString();
      const targetConversationId = activeConversationId;
      const newConvId = nextId('conv');
      const resolvedConversationId = targetConversationId ?? newConvId;

      const existingConversation = targetConversationId
        ? conversationsRef.current.find((item) => item.id === targetConversationId) ?? null
        : null;
      const priorTurns = existingConversation
        ? buildConversationContext(existingConversation.messages)
        : [];
      const contextTurns: ConversationTurnInput[] = [
        ...priorTurns,
        { role: 'user', content: prompt },
      ];

      const userMessage = createUserMessage(
        nextId('user'),
        prompt,
        providerId,
        timestamp,
        attachments
      );
      const loadingAssistantId = nextId('asst');
      const loadingAssistant: ChatMessage =
        providerId === 'openai'
          ? {
              id: loadingAssistantId,
              role: 'assistant',
              text: 'Waiting for OpenAI response…',
              providerId: 'openai',
              createdAt: timestamp,
              isSample: false,
              status: 'loading',
            }
          : createLoadingAssistantMessage(loadingAssistantId, providerId, timestamp);

      setConversations((prev) => {
        const result = appendExchangeToConversations(prev, {
          activeConversationId: targetConversationId,
          newConversationId: newConvId,
          userMessage,
          assistantMessage: loadingAssistant,
          providerId,
          timestamp,
        });
        setActiveConversationId(result.activeId);
        return result.conversations;
      });

      setInputValue('');
      setAttachments([]);
      setNotice(null);
      setViewMode('expanded');

      if (providerId === 'openai') {
        void resolveOpenAIResponse({
          conversationId: resolvedConversationId,
          assistantMessageId: loadingAssistantId,
          contextTurns,
        });
      } else {
        resolveSampleResponse({
          conversationId: resolvedConversationId,
          assistantMessageId: loadingAssistantId,
          prompt,
          requestProviderId: providerId,
        });
      }
    },
    [
      activeConversationId,
      attachments,
      providerId,
      resolveOpenAIResponse,
      resolveSampleResponse,
    ]
  );

  const handleRetryMessage = useCallback(
    (assistantMessageId: string) => {
      const conv = conversationsRef.current.find((item) =>
        item.messages.some((msg) => msg.id === assistantMessageId)
      );
      if (!conv) {
        return;
      }
      const assistantIndex = conv.messages.findIndex((msg) => msg.id === assistantMessageId);
      const previousUserMessage =
        assistantIndex > 0 ? conv.messages[assistantIndex - 1] : null;
      const promptText = previousUserMessage?.role === 'user' ? previousUserMessage.text : conv.title;
      const retryProvider = conv.messages[assistantIndex].providerId;
      const timestamp = new Date().toISOString();

      const loadingMsg: ChatMessage =
        retryProvider === 'openai'
          ? {
              id: assistantMessageId,
              role: 'assistant',
              text: 'Waiting for OpenAI response…',
              providerId: 'openai',
              createdAt: timestamp,
              isSample: false,
              status: 'loading',
            }
          : createLoadingAssistantMessage(assistantMessageId, retryProvider, timestamp);

      setConversations((prev) =>
        replaceAssistantMessage(prev, conv.id, assistantMessageId, loadingMsg)
      );

      if (retryProvider === 'openai') {
        const contextTurns = buildConversationContext(conv.messages, assistantMessageId);
        void resolveOpenAIResponse({
          conversationId: conv.id,
          assistantMessageId,
          contextTurns: contextTurns.length > 0 ? contextTurns : [{ role: 'user', content: promptText }],
        });
      } else {
        resolveSampleResponse({
          conversationId: conv.id,
          assistantMessageId,
          prompt: promptText,
          requestProviderId: retryProvider,
        });
      }
    },
    [resolveOpenAIResponse, resolveSampleResponse]
  );

  const handleFilesSelected = useCallback(
    (fileList: FileList) => {
      const files = Array.from(fileList).map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type,
      }));
      const result = validateAttachmentFiles(files, attachments, (index, name) =>
        nextId(`att-${index}-${name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`)
      );

      if (result.accepted.length > 0) {
        setAttachments((prev) => [...prev, ...result.accepted]);
      }

      if (result.rejectedNames.length > 0) {
        setNotice({
          kind: 'attachment',
          title: 'Unsupported file type',
          detail: `Only PDF and text files (.pdf, .txt, .md) are accepted. Skipped: ${result.rejectedNames.join(', ')}.`,
        });
      } else if (result.oversizedNames.length > 0) {
        setNotice({
          kind: 'attachment',
          title: 'File too large',
          detail: `Preview limit is 20 MB per file. Skipped: ${result.oversizedNames.join(', ')}.`,
        });
      } else if (result.accepted.length > 0) {
        setNotice({
          kind: 'attachment',
          title: 'Attachment ready',
          detail: 'File names are shown for preview only; document analysis is not connected yet.',
        });
      }
    },
    [attachments]
  );

  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleToggleMessageExpand = useCallback((messageId: string) => {
    setExpandedMessageIds((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  }, []);

  const handleToggleMessageSave = useCallback((messageId: string) => {
    setSavedMessageIds((prev) => toggleSavedId(prev, messageId));
  }, []);

  const handleToggleOriginalSave = useCallback((messageId: string) => {
    setSavedOriginalIds((prev) => toggleSavedId(prev, messageId));
  }, []);

  const handleNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setInputValue('');
    setAttachments([]);
    setNotice(null);
  }, []);

  const handleSelectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
    setNotice(null);
  }, []);

  const handleDeleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        const removedIds = new Set(target.messages.map((msg) => msg.id));
        setSavedMessageIds((saved) => saved.filter((savedId) => !removedIds.has(savedId)));
        setSavedOriginalIds((saved) => saved.filter((savedId) => !removedIds.has(savedId)));
      }
      const next = prev.filter((item) => item.id !== id);
      setActiveConversationId((currentActive) =>
        currentActive === id ? (next[0]?.id ?? null) : currentActive
      );
      return next;
    });
  }, []);

  const handleResetSamples = useCallback(() => {
    pendingTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    pendingTimersRef.current = [];
    setPendingCount(0);

    const fresh = cloneInitialConversations();
    setConversations(fresh);
    setActiveConversationId(fresh[0]?.id ?? null);
    setExpandedMessageIds({});
    setSavedMessageIds([]);
    setSavedOriginalIds([]);
    setSummarizingByMessage({});
    setSummaryErrorsByMessage({});
    setAttachments([]);
    setNotice(null);
  }, []);

  const handleEmptySubmitAttempt = useCallback(() => {
    setNotice({
      kind: 'validation',
      title: 'Enter a question first',
      detail: 'Blank inquiries cannot be submitted.',
    });
  }, []);

  const handleMicrophoneClick = useCallback(() => {
    setNotice({
      kind: 'microphone',
      title: 'Voice input unavailable',
      detail: 'Microphone capture and speech engines are not connected in this version.',
    });
  }, []);

  const handleAudioPlaybackClick = useCallback(() => {
    setNotice({
      kind: 'audio',
      title: 'Audio playback unavailable',
      detail: 'No speech synthesis engine is connected; controls preview layout and speed preference only.',
    });
  }, []);

  const handleDismissNotice = useCallback(() => {
    setNotice(null);
  }, []);

  return (
    <div
      data-window-mode={viewMode}
      className="relative min-h-screen w-full overflow-hidden overflow-x-hidden"
    >
      <DesktopBackdrop theme={preferences.theme} />

      {viewMode === 'compact' && (
        <CompactAssistant
          panelRef={compactDrag.panelRef}
          width={compactDrag.panelWidth}
          position={compactDrag.position}
          inputValue={inputValue}
          providerId={providerId}
          attachments={attachments}
          notice={notice}
          isLoading={isLoading}
          openAIConfigured={openAIStatus.configured}
          onInputChange={setInputValue}
          onSubmit={handleSubmitPrompt}
          onProviderChange={setProviderId}
          onFilesSelected={handleFilesSelected}
          onRemoveAttachment={handleRemoveAttachment}
          onExpand={() => {
            setNotice(null);
            setViewMode('expanded');
          }}
          onMinimize={() => {
            setNotice(null);
            setViewMode('minimized');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onMicrophoneClick={handleMicrophoneClick}
          onEmptySubmitAttempt={handleEmptySubmitAttempt}
          onDismissNotice={handleDismissNotice}
          onDragStart={compactDrag.handleDragStart}
        />
      )}

      {viewMode === 'expanded' && (
        <ExpandedAssistant
          conversations={conversations}
          activeConversation={activeConversation}
          providerId={providerId}
          inputValue={inputValue}
          attachments={attachments}
          expandedMessageIds={expandedMessageIds}
          savedMessageIds={savedMessageIds}
          savedOriginalIds={savedOriginalIds}
          summarizingByMessage={summarizingByMessage}
          summaryErrorsByMessage={summaryErrorsByMessage}
          preferences={preferences}
          notice={notice}
          isLoading={isLoading}
          openAIConfigured={openAIStatus.configured}
          onInputChange={setInputValue}
          onSubmit={handleSubmitPrompt}
          onProviderChange={setProviderId}
          onFilesSelected={handleFilesSelected}
          onRemoveAttachment={handleRemoveAttachment}
          onSelectConversation={handleSelectConversation}
          onNewConversation={handleNewConversation}
          onDeleteConversation={handleDeleteConversation}
          onToggleMessageExpand={handleToggleMessageExpand}
          onToggleMessageSave={handleToggleMessageSave}
          onToggleOriginalSave={handleToggleOriginalSave}
          onRequestSummaryMode={handleRequestSummaryMode}
          onRetryMessage={handleRetryMessage}
          onReadingSpeedChange={(speed) => handleUpdatePreferences({ readingSpeed: speed })}
          onCollapse={() => {
            setNotice(null);
            setViewMode('compact');
          }}
          onMinimize={() => {
            setNotice(null);
            setViewMode('minimized');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onMicrophoneClick={handleMicrophoneClick}
          onEmptySubmitAttempt={handleEmptySubmitAttempt}
          onAudioPlaybackClick={handleAudioPlaybackClick}
          onDismissNotice={handleDismissNotice}
        />
      )}

      {viewMode === 'minimized' && (
        <MinimizedBar
          position={minimizedDrag.position}
          onRestore={() => setViewMode('compact')}
          onExpand={() => setViewMode('expanded')}
          onDragStart={minimizedDrag.handleDragStart}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        preferences={preferences}
        openAIStatus={openAIStatus}
        onOpenAIStatusChange={setOpenAIStatus}
        onUpdatePreferences={handleUpdatePreferences}
        onResetSamples={handleResetSamples}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
