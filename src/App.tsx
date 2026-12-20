import { useCallback, useEffect, useRef, useState } from 'react';
import { CompactAssistant } from './components/CompactAssistant';
import { DesktopBackdrop } from './components/DesktopBackdrop';
import { ExpandedAssistant } from './components/ExpandedAssistant';
import { MinimizedBar } from './components/MinimizedBar';
import { SettingsModal } from './components/SettingsModal';
import { UpdateNoticeBanner } from './components/UpdateNoticeBanner';
import { useDraggableCompactPanel, useDraggableMinimizedBar } from './hooks/useDraggablePanel';
import { useSpeechPlayback } from './hooks/useSpeechPlayback';
import { useVoiceInput } from './hooks/useVoiceInput';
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
  getLatestAssistantMessage,
  replaceAssistantMessage,
  shouldStartNewConversationForProvider,
} from './lib/conversationUtils';
import {
  getOriginalResponseText,
  updateMessageSummaryCache,
} from './lib/summaryUtils';
import {
  SUPPORTED_SPEECH_LANGUAGES,
  type SpeechReadingMode,
} from './services/voice';
import {
  DEFAULT_PROVIDER_ID,
  INITIAL_CONVERSATIONS,
  ProviderClientError,
  fetchAllProviderStatuses,
  getProviderById,
  isLiveProviderId,
  sampleAdapter,
  sendProviderConversation,
  type ChatMessage,
  type ConversationTurnInput,
  type LiveProviderId,
  type ProviderId,
  type ProviderStatusDTO,
} from './services/ai';
import {
  SummarizationClientError,
  requestStructuredSummary,
  type SummaryMode,
} from './services/summarization';
import {
  checkForDesktopUpdates,
  closeDesktopWindow,
  dismissDesktopUpdate,
  downloadDesktopUpdate,
  getDesktopState,
  installDesktopUpdate,
  isDesktopApp,
  quitDesktopApp,
  sendDesktopNotification,
  setDesktopWindowMode,
  subscribeDesktopFocusInput,
  subscribeDesktopModeChanged,
  subscribeDesktopSettingsChanged,
  subscribeDesktopUpdateChanged,
  subscribeDesktopVisibilityChanged,
  updateDesktopSettings,
} from './services/desktop/desktopClient';
import {
  PLAYBACK_SPEED_OPTIONS,
  type AssistantViewMode,
  type AttachmentMeta,
  type Conversation,
  type InlineNotice,
  type PlaybackSpeed,
  type UserPreferences,
} from './types/audio';
import type {
  DesktopSettings,
  DesktopSettingsUpdateResult,
  DesktopStatusSnapshot,
  UpdateStatusSnapshot,
} from './types/desktop';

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
  voiceURI: '',
  voiceLanguage: 'auto',
  speechReadingMode: 'summary',
  autoSubmitVoice: false,
  defaultProviderId: DEFAULT_PROVIDER_ID,
};

const DEFAULT_PROVIDER_STATUSES: Record<LiveProviderId, ProviderStatusDTO> = {
  openai: {
    providerId: 'openai',
    displayName: 'GPT',
    vendor: 'OpenAI',
    configured: false,
    source: 'none',
    maskedHint: null,
    model: 'gpt-4o-mini',
    validatedAt: null,
  },
  anthropic: {
    providerId: 'anthropic',
    displayName: 'Claude',
    vendor: 'Anthropic',
    configured: false,
    source: 'none',
    maskedHint: null,
    model: 'claude-sonnet-5-5',
    validatedAt: null,
  },
  xai: {
    providerId: 'xai',
    displayName: 'Grok',
    vendor: 'xAI',
    configured: false,
    source: 'none',
    maskedHint: null,
    model: 'grok-4.7',
    validatedAt: null,
  },
  google: {
    providerId: 'google',
    displayName: 'Gemini',
    vendor: 'Google',
    configured: false,
    source: 'none',
    maskedHint: null,
    model: 'gemini-helium',
    validatedAt: null,
  },
};

function sanitizeSpeed(value: unknown): PlaybackSpeed {
  return PLAYBACK_SPEED_OPTIONS.includes(value as PlaybackSpeed)
    ? (value as PlaybackSpeed)
    : '1.0×';
}

function sanitizeVoiceLanguage(value: unknown): string {
  if (typeof value !== 'string') {
    return 'auto';
  }
  return SUPPORTED_SPEECH_LANGUAGES.some((item) => item.code === value) ? value : 'auto';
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
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      voiceLanguage: sanitizeVoiceLanguage(parsed.voiceLanguage),
      speechReadingMode: parsed.speechReadingMode === 'full' ? 'full' : 'summary',
      autoSubmitVoice: Boolean(parsed.autoSubmitVoice),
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
  const [providerStatuses, setProviderStatuses] =
    useState<Record<LiveProviderId, ProviderStatusDTO>>(DEFAULT_PROVIDER_STATUSES);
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
  const [desktopState, setDesktopState] = useState<DesktopStatusSnapshot | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusSnapshot | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const isDesktop = isDesktopApp();

  const pendingTimersRef = useRef<number[]>([]);
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;
  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const preferencesRef = useRef<UserPreferences>(preferences);
  preferencesRef.current = preferences;
  const desktopStateRef = useRef<DesktopStatusSnapshot | null>(desktopState);
  desktopStateRef.current = desktopState;
  const desktopVisibilityRef = useRef<{ isVisible: boolean; isFocused: boolean }>({
    isVisible: true,
    isFocused: true,
  });
  const desktopHydratedRef = useRef(false);
  const ignoreNextModeSyncRef = useRef(false);
  const viewModeRef = useRef<AssistantViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const pendingAutoReadRef = useRef<{
    conversationId: string;
    messageId: string;
  } | null>(null);

  const compactDrag = useDraggableCompactPanel(viewMode === 'compact');
  const minimizedDrag = useDraggableMinimizedBar();

  const speech = useSpeechPlayback({
    speed: preferences.readingSpeed,
    voiceURI: preferences.voiceURI,
    language: preferences.voiceLanguage,
    defaultReadingMode: preferences.speechReadingMode,
  });
  const speakMessageRef = useRef(speech.speakMessage);
  speakMessageRef.current = speech.speakMessage;
  const stopPlaybackRef = useRef(speech.stopPlayback);
  stopPlaybackRef.current = speech.stopPlayback;

  useEffect(() => {
    let active = true;
    fetchAllProviderStatuses()
      .then((statuses) => {
        if (!active) {
          return;
        }
        setProviderStatuses((prev) => ({
          ...prev,
          ...statuses,
        }));
      })
      .catch(() => {
        // Leave default unconfigured statuses cleanly if server status route is unreachable.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isDesktop) {
      return;
    }
    let active = true;
    document.documentElement.classList.add('audio-desktop-transparent');

    getDesktopState()
      .then((snapshot) => {
        if (!active || !snapshot) {
          return;
        }
        setDesktopState(snapshot);
        setUpdateStatus(snapshot.updateStatus);
        desktopVisibilityRef.current = {
          isVisible: snapshot.isVisible,
          isFocused: snapshot.isFocused,
        };
        desktopHydratedRef.current = true;
        if (snapshot.mode !== viewModeRef.current) {
          ignoreNextModeSyncRef.current = true;
          setViewMode(snapshot.mode);
        }
      })
      .catch(() => {
        desktopHydratedRef.current = true;
      });

    const unsubMode = subscribeDesktopModeChanged((mode) => {
      if (mode !== viewModeRef.current) {
        ignoreNextModeSyncRef.current = true;
        setViewMode(mode);
      }
    });
    const unsubFocus = subscribeDesktopFocusInput(() => {
      setFocusSignal((prev) => prev + 1);
    });
    const unsubSettings = subscribeDesktopSettingsChanged((snapshot) => {
      setDesktopState(snapshot);
      if (snapshot.updateStatus) {
        setUpdateStatus(snapshot.updateStatus);
      }
    });
    const unsubVisibility = subscribeDesktopVisibilityChanged((visibility) => {
      desktopVisibilityRef.current = visibility;
    });
    const unsubUpdate = subscribeDesktopUpdateChanged((nextStatus) => {
      setUpdateStatus(nextStatus);
    });

    return () => {
      active = false;
      desktopHydratedRef.current = false;
      document.documentElement.classList.remove('audio-desktop-transparent');
      unsubMode();
      unsubFocus();
      unsubSettings();
      unsubVisibility();
      unsubUpdate();
    };
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop || !desktopHydratedRef.current) {
      return;
    }
    if (ignoreNextModeSyncRef.current) {
      ignoreNextModeSyncRef.current = false;
      return;
    }
    void setDesktopWindowMode(viewMode);
  }, [isDesktop, viewMode]);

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

  const handleProviderStatusChange = useCallback(
    (targetProviderId: LiveProviderId, status: ProviderStatusDTO) => {
      setProviderStatuses((prev) => ({ ...prev, [targetProviderId]: status }));
    },
    []
  );

  const handleUpdateDesktopSettings = useCallback(
    async (patch: Partial<DesktopSettings>): Promise<DesktopSettingsUpdateResult | null> => {
      const result = await updateDesktopSettings(patch);
      if (result) {
        setDesktopState((prev) =>
          prev
            ? {
                ...prev,
                settings: result.settings,
                shortcutStatus: result.shortcutStatus,
              }
            : prev
        );
      }
      return result;
    },
    []
  );

  const handleCloseDesktopWindow = useCallback(() => {
    void closeDesktopWindow();
  }, []);

  const handleQuitDesktopApp = useCallback(() => {
    void quitDesktopApp();
  }, []);

  const handleCheckForUpdates = useCallback(() => {
    void checkForDesktopUpdates().then((result) => {
      if (result?.status) {
        setUpdateStatus(result.status);
      }
    });
  }, []);

  const handleDownloadUpdate = useCallback(() => {
    void downloadDesktopUpdate().then((result) => {
      if (result?.status) {
        setUpdateStatus(result.status);
      }
    });
  }, []);

  const handleInstallUpdate = useCallback(() => {
    void installDesktopUpdate().then((result) => {
      if (result?.status) {
        setUpdateStatus(result.status);
      }
    });
  }, []);

  const handleDismissUpdate = useCallback(() => {
    void dismissDesktopUpdate().then((result) => {
      if (result?.status) {
        setUpdateStatus(result.status);
      }
    });
  }, []);

  const notifyIfBackground = useCallback((title: string, body: string) => {
    const state = desktopStateRef.current;
    if (!state || !state.settings.notificationsEnabled) {
      return;
    }
    const visibility = desktopVisibilityRef.current;
    if (visibility.isVisible && visibility.isFocused) {
      return;
    }
    void sendDesktopNotification({ title, body });
  }, []);

  const handleProviderChange = useCallback(
    (nextProviderId: ProviderId) => {
      setProviderId(nextProviderId);
      const currentConv = activeConversationId
        ? conversationsRef.current.find((item) => item.id === activeConversationId) ?? null
        : null;
      if (currentConv && shouldStartNewConversationForProvider(currentConv, nextProviderId)) {
        const previousVendor = getProviderById(currentConv.providerId).name;
        const nextVendor = getProviderById(nextProviderId).name;
        setNotice({
          kind: 'provider',
          title: 'Separate thread per provider',
          detail: `Keeping this ${previousVendor} conversation intact. Your next question starts a new ${nextVendor} thread.`,
        });
      } else {
        setNotice((prev) => (prev?.kind === 'provider' ? null : prev));
      }
    },
    [activeConversationId]
  );

  const runSummarizationForMessage = useCallback(
    async (options: {
      conversationId: string;
      messageId: string;
      question?: string;
      originalResponse: string;
      mode: SummaryMode;
      responseOrigin: LiveProviderId | 'sample';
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
        const currentConv = conversationsRef.current.find((item) => item.id === conversationId);
        const currentMsg = currentConv?.messages.find((item) => item.id === messageId);
        const updatedMessageForSpeech: ChatMessage | null =
          currentMsg?.response
            ? {
                ...currentMsg,
                response: updateMessageSummaryCache(currentMsg.response, structured),
              }
            : null;
        const updatedConvTitle = currentConv?.title ?? '';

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

        const pendingAuto = pendingAutoReadRef.current;
        if (
          mode === 'short' &&
          pendingAuto &&
          pendingAuto.conversationId === conversationId &&
          pendingAuto.messageId === messageId
        ) {
          pendingAutoReadRef.current = null;
          if (
            preferencesRef.current.autoSpeech &&
            activeConversationIdRef.current === conversationId &&
            updatedMessageForSpeech
          ) {
            speakMessageRef.current(
              updatedMessageForSpeech,
              conversationId,
              updatedConvTitle || 'Current response',
              'summary'
            );
          }
        }
      } catch (error) {
        const message =
          error instanceof SummarizationClientError
            ? error.message
            : 'Unable to structure this summary right now. Please retry.';
        setSummaryErrorsByMessage((prev) => ({
          ...prev,
          [messageId]: { mode, message },
        }));

        const pendingAuto = pendingAutoReadRef.current;
        if (
          mode === 'short' &&
          pendingAuto &&
          pendingAuto.conversationId === conversationId &&
          pendingAuto.messageId === messageId
        ) {
          pendingAutoReadRef.current = null;
          if (
            preferencesRef.current.autoSpeech &&
            activeConversationIdRef.current === conversationId
          ) {
            const conv = conversationsRef.current.find((item) => item.id === conversationId);
            const fallbackMsg = conv?.messages.find((item) => item.id === messageId);
            if (fallbackMsg) {
              speakMessageRef.current(
                fallbackMsg,
                conversationId,
                conv?.title ?? 'Current response',
                'summary'
              );
            }
          }
        }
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
        responseOrigin: isLiveProviderId(targetMsg.response.origin)
          ? targetMsg.response.origin
          : 'sample',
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
          if (preferencesRef.current.autoSpeech) {
            if (preferencesRef.current.speechReadingMode === 'full') {
              if (activeConversationIdRef.current === conversationId) {
                const conv = conversationsRef.current.find((item) => item.id === conversationId);
                speakMessageRef.current(
                  readyMessage,
                  conversationId,
                  conv?.title ?? prompt,
                  'full'
                );
              }
            } else {
              pendingAutoReadRef.current = { conversationId, messageId: assistantMessageId };
            }
          }
          notifyIfBackground(
            `AUDIO · ${getProviderById(requestProviderId).name}`,
            payload.headline || 'Your response is ready.'
          );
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
    [notifyIfBackground, preferences.defaultAnswerView, runSummarizationForMessage]
  );

  const resolveLiveResponse = useCallback(
    async (options: {
      conversationId: string;
      assistantMessageId: string;
      targetProviderId: LiveProviderId;
      contextTurns: ConversationTurnInput[];
    }) => {
      const { conversationId, assistantMessageId, targetProviderId, contextTurns } = options;
      const vendorLabel = getProviderById(targetProviderId).vendor;
      setPendingCount((prev) => prev + 1);

      try {
        const payload = await sendProviderConversation(targetProviderId, contextTurns);
        const resolvedAt = new Date().toISOString();
        const readyMessage: ChatMessage = {
          id: assistantMessageId,
          role: 'assistant',
          text: payload.headline,
          providerId: targetProviderId,
          createdAt: resolvedAt,
          isSample: false,
          status: 'ready',
          response: { ...payload, origin: targetProviderId },
        };
        setConversations((prev) =>
          replaceAssistantMessage(prev, conversationId, assistantMessageId, readyMessage)
        );
        if (preferences.defaultAnswerView === 'full') {
          setExpandedMessageIds((prev) => ({ ...prev, [assistantMessageId]: true }));
        }
        const latestUserTurn = [...contextTurns].reverse().find((t) => t.role === 'user')?.content;
        const originalText = getOriginalResponseText(payload);
        if (preferencesRef.current.autoSpeech && originalText) {
          if (preferencesRef.current.speechReadingMode === 'full') {
            if (activeConversationIdRef.current === conversationId) {
              const conv = conversationsRef.current.find((item) => item.id === conversationId);
              speakMessageRef.current(
                readyMessage,
                conversationId,
                conv?.title ?? latestUserTurn ?? 'Current response',
                'full'
              );
            }
          } else {
            pendingAutoReadRef.current = { conversationId, messageId: assistantMessageId };
          }
        }
        notifyIfBackground(
          `AUDIO · ${getProviderById(targetProviderId).name}`,
          payload.headline || 'Your response is ready.'
        );
        if (originalText) {
          // Shared pipeline: Provider original response -> Summarization engine -> Structured answer
          void runSummarizationForMessage({
            conversationId,
            messageId: assistantMessageId,
            question: latestUserTurn,
            originalResponse: originalText,
            mode: 'short',
            responseOrigin: targetProviderId,
          });
        }
      } catch (error) {
        const resolvedAt = new Date().toISOString();
        const message =
          error instanceof ProviderClientError
            ? error.message
            : `An unexpected error occurred while contacting ${vendorLabel}. Please retry.`;
        const code = error instanceof ProviderClientError ? error.code : 'SERVER_ERROR';

        setConversations((prev) =>
          replaceAssistantMessage(prev, conversationId, assistantMessageId, {
            id: assistantMessageId,
            role: 'assistant',
            text: message,
            providerId: targetProviderId,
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
    [notifyIfBackground, preferences.defaultAnswerView, runSummarizationForMessage]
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
      const existingConversation = activeConversationId
        ? conversationsRef.current.find((item) => item.id === activeConversationId) ?? null
        : null;
      const startsNewThread = shouldStartNewConversationForProvider(
        existingConversation,
        providerId
      );
      const effectiveTargetConvId = startsNewThread ? null : activeConversationId;
      const newConvId = nextId('conv');
      const resolvedConversationId = effectiveTargetConvId ?? newConvId;

      const priorTurns =
        effectiveTargetConvId && existingConversation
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
      const loadingAssistant: ChatMessage = isLiveProviderId(providerId)
        ? {
            id: loadingAssistantId,
            role: 'assistant',
            text: `Waiting for ${getProviderById(providerId).vendor} response…`,
            providerId,
            createdAt: timestamp,
            isSample: false,
            status: 'loading',
          }
        : createLoadingAssistantMessage(loadingAssistantId, providerId, timestamp);

      setConversations((prev) => {
        const result = appendExchangeToConversations(prev, {
          activeConversationId: effectiveTargetConvId,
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

      if (isLiveProviderId(providerId)) {
        void resolveLiveResponse({
          conversationId: resolvedConversationId,
          assistantMessageId: loadingAssistantId,
          targetProviderId: providerId,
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
      resolveLiveResponse,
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

      const loadingMsg: ChatMessage = isLiveProviderId(retryProvider)
        ? {
            id: assistantMessageId,
            role: 'assistant',
            text: `Waiting for ${getProviderById(retryProvider).vendor} response…`,
            providerId: retryProvider,
            createdAt: timestamp,
            isSample: false,
            status: 'loading',
          }
        : createLoadingAssistantMessage(assistantMessageId, retryProvider, timestamp);

      setConversations((prev) =>
        replaceAssistantMessage(prev, conv.id, assistantMessageId, loadingMsg)
      );

      if (isLiveProviderId(retryProvider)) {
        const contextTurns = buildConversationContext(conv.messages, assistantMessageId);
        void resolveLiveResponse({
          conversationId: conv.id,
          assistantMessageId,
          targetProviderId: retryProvider,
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
    [resolveLiveResponse, resolveSampleResponse]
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

  const voiceInput = useVoiceInput({
    currentInput: inputValue,
    language: preferences.voiceLanguage,
    autoSubmitVoice: preferences.autoSubmitVoice,
    disabled: isLoading,
    onInputChange: setInputValue,
    onAutoSubmit: handleSubmitPrompt,
  });

  const handleNewConversation = useCallback(() => {
    stopPlaybackRef.current();
    pendingAutoReadRef.current = null;
    setActiveConversationId(null);
    setInputValue('');
    setAttachments([]);
    setNotice(null);
  }, []);

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (id !== activeConversationIdRef.current) {
        stopPlaybackRef.current();
        pendingAutoReadRef.current = null;
      }
      setActiveConversationId(id);
      setNotice(null);
    },
    []
  );

  const handleDeleteConversation = useCallback((id: string) => {
    if (
      id === activeConversationIdRef.current ||
      speech.playbackState.conversationId === id
    ) {
      stopPlaybackRef.current();
      pendingAutoReadRef.current = null;
    }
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
  }, [speech.playbackState.conversationId]);

  const handleResetSamples = useCallback(() => {
    stopPlaybackRef.current();
    pendingAutoReadRef.current = null;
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

  const handlePlayLatest = useCallback(() => {
    const conv = activeConversationIdRef.current
      ? conversationsRef.current.find((item) => item.id === activeConversationIdRef.current) ?? null
      : null;
    const latest = getLatestAssistantMessage(conv);
    if (!conv || !latest?.response) {
      return;
    }
    speech.speakMessage(
      latest,
      conv.id,
      conv.title,
      preferencesRef.current.speechReadingMode
    );
  }, [speech]);

  const handleReplayPlayback = useCallback(() => {
    if (speech.playbackState.messageId) {
      speech.replayPlayback();
      return;
    }
    handlePlayLatest();
  }, [handlePlayLatest, speech]);

  const handleReadingModeChange = useCallback(
    (nextMode: SpeechReadingMode) => {
      handleUpdatePreferences({ speechReadingMode: nextMode });
      const activeMsgId = speech.playbackState.messageId;
      const activeConvId = speech.playbackState.conversationId;
      if (
        (speech.playbackState.status === 'speaking' ||
          speech.playbackState.status === 'paused') &&
        activeMsgId &&
        activeConvId
      ) {
        const conv = conversationsRef.current.find((item) => item.id === activeConvId);
        const msg = conv?.messages.find((item) => item.id === activeMsgId);
        if (conv && msg) {
          speech.speakMessage(msg, conv.id, conv.title, nextMode);
        }
      }
    },
    [handleUpdatePreferences, speech]
  );

  const handleToggleSpeakMessage = useCallback(
    (message: ChatMessage, mode: SpeechReadingMode) => {
      const conv = conversationsRef.current.find((item) =>
        item.messages.some((msg) => msg.id === message.id)
      );
      if (!conv) {
        return;
      }
      speech.toggleMessagePlayback(message, conv.id, conv.title, mode);
    },
    [speech]
  );

  const handleDismissNotice = useCallback(() => {
    setNotice(null);
  }, []);

  return (
    <div
      data-window-mode={viewMode}
      data-desktop={isDesktop ? 'true' : 'false'}
      className="relative min-h-screen w-full overflow-hidden overflow-x-hidden"
    >
      <DesktopBackdrop theme={preferences.theme} isDesktop={isDesktop} />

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
          providerStatuses={providerStatuses}
          onInputChange={setInputValue}
          onSubmit={handleSubmitPrompt}
          onProviderChange={handleProviderChange}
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
          voiceInputState={voiceInput.voiceInputState}
          onToggleVoiceInput={voiceInput.toggleRecording}
          onStopVoiceInput={voiceInput.stopRecording}
          onCancelVoiceInput={voiceInput.cancelRecording}
          onDismissVoiceError={voiceInput.clearVoiceError}
          onEmptySubmitAttempt={handleEmptySubmitAttempt}
          onDismissNotice={handleDismissNotice}
          onDragStart={compactDrag.handleDragStart}
          isDesktop={isDesktop}
          alwaysOnTop={desktopState?.settings.alwaysOnTop ?? true}
          focusSignal={focusSignal}
          onCloseWindow={handleCloseDesktopWindow}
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
          providerStatuses={providerStatuses}
          onInputChange={setInputValue}
          onSubmit={handleSubmitPrompt}
          onProviderChange={handleProviderChange}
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
          voiceInputState={voiceInput.voiceInputState}
          onToggleVoiceInput={voiceInput.toggleRecording}
          onStopVoiceInput={voiceInput.stopRecording}
          onCancelVoiceInput={voiceInput.cancelRecording}
          onDismissVoiceError={voiceInput.clearVoiceError}
          playbackState={speech.playbackState}
          onPlayLatest={handlePlayLatest}
          onPausePlayback={speech.pausePlayback}
          onResumePlayback={speech.resumePlayback}
          onStopPlayback={speech.stopPlayback}
          onReplayPlayback={handleReplayPlayback}
          onReadingModeChange={handleReadingModeChange}
          onToggleSpeakMessage={handleToggleSpeakMessage}
          onEmptySubmitAttempt={handleEmptySubmitAttempt}
          onDismissNotice={handleDismissNotice}
          isDesktop={isDesktop}
          focusSignal={focusSignal}
          onCloseWindow={handleCloseDesktopWindow}
        />
      )}

      {viewMode === 'minimized' && (
        <MinimizedBar
          position={minimizedDrag.position}
          isDesktop={isDesktop}
          onRestore={() => setViewMode('compact')}
          onExpand={() => setViewMode('expanded')}
          onDragStart={minimizedDrag.handleDragStart}
        />
      )}

      {isDesktop && updateStatus && (
        <UpdateNoticeBanner
          updateStatus={updateStatus}
          hidden={settingsOpen}
          onDownloadUpdate={handleDownloadUpdate}
          onInstallUpdate={handleInstallUpdate}
          onDismissUpdate={handleDismissUpdate}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        preferences={preferences}
        availableVoices={speech.availableVoices}
        speechSupported={speech.playbackState.isSupported}
        voiceInputSupported={voiceInput.voiceInputState.isSupported}
        providerStatuses={providerStatuses}
        onProviderStatusChange={handleProviderStatusChange}
        onUpdatePreferences={handleUpdatePreferences}
        onResetSamples={handleResetSamples}
        onClose={() => setSettingsOpen(false)}
        desktopState={desktopState}
        onUpdateDesktopSettings={handleUpdateDesktopSettings}
        onQuitDesktopApp={handleQuitDesktopApp}
        updateStatus={updateStatus}
        onCheckForUpdates={handleCheckForUpdates}
        onDownloadUpdate={handleDownloadUpdate}
        onInstallUpdate={handleInstallUpdate}
        onDismissUpdate={handleDismissUpdate}
      />
    </div>
  );
}
