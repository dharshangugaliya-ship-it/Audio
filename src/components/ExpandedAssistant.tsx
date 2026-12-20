import { useEffect, useRef, useState } from 'react';
import { Minimize2, Minus, PanelLeft, Plus, Settings, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ProviderSelector } from './ProviderSelector';
import { HistorySidebar, type HistoryTab } from './HistorySidebar';
import { AnswerEntry } from './AnswerEntry';
import { AudioPlaybackBar } from './AudioPlaybackBar';
import { Composer } from './Composer';
import { InlineNoticeBar } from './InlineNoticeBar';
import { filterConversations, getLatestAssistantMessage } from '../lib/conversationUtils';
import { getActiveSummary } from '../lib/summaryUtils';
import {
  STARTER_PROMPTS,
  getProviderById,
  isLiveProviderId,
  type LiveProviderId,
  type ProviderId,
  type ProviderStatusDTO,
} from '../services/ai';
import type { SummaryMode } from '../services/summarization';
import type {
  SpeechPlaybackState,
  SpeechReadingMode,
  VoiceInputState,
} from '../services/voice';
import type {
  AttachmentMeta,
  Conversation,
  InlineNotice,
  PlaybackSpeed,
  UserPreferences,
} from '../types/audio';

interface ExpandedAssistantProps {
  conversations: readonly Conversation[];
  activeConversation: Conversation | null;
  providerId: ProviderId;
  inputValue: string;
  attachments: readonly AttachmentMeta[];
  expandedMessageIds: Record<string, boolean>;
  savedMessageIds: readonly string[];
  savedOriginalIds: readonly string[];
  summarizingByMessage: Record<string, SummaryMode | undefined>;
  summaryErrorsByMessage: Record<string, { mode: SummaryMode; message: string } | undefined>;
  preferences: UserPreferences;
  notice: InlineNotice | null;
  isLoading: boolean;
  providerStatuses: Partial<Record<LiveProviderId, ProviderStatusDTO>>;
  onInputChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onProviderChange: (providerId: ProviderId) => void;
  onFilesSelected: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onToggleMessageExpand: (messageId: string) => void;
  onToggleMessageSave: (messageId: string) => void;
  onToggleOriginalSave: (messageId: string) => void;
  onRequestSummaryMode: (messageId: string, mode: SummaryMode) => void;
  onRetryMessage: (messageId: string) => void;
  onReadingSpeedChange: (speed: PlaybackSpeed) => void;
  onCollapse: () => void;
  onMinimize: () => void;
  onOpenSettings: () => void;
  voiceInputState: VoiceInputState;
  onToggleVoiceInput: () => void;
  onStopVoiceInput: () => void;
  onCancelVoiceInput: () => void;
  onDismissVoiceError: () => void;
  playbackState: SpeechPlaybackState;
  onPlayLatest: () => void;
  onPausePlayback: () => void;
  onResumePlayback: () => void;
  onStopPlayback: () => void;
  onReplayPlayback: () => void;
  onReadingModeChange: (mode: SpeechReadingMode) => void;
  onToggleSpeakMessage: (message: Conversation['messages'][number], mode: SpeechReadingMode) => void;
  onEmptySubmitAttempt: () => void;
  onDismissNotice: () => void;
  isDesktop?: boolean;
  focusSignal?: number;
  onCloseWindow?: () => void;
}

export function ExpandedAssistant({
  conversations,
  activeConversation,
  providerId,
  inputValue,
  attachments,
  expandedMessageIds,
  savedMessageIds,
  savedOriginalIds,
  summarizingByMessage,
  summaryErrorsByMessage,
  preferences,
  notice,
  isLoading,
  providerStatuses,
  onInputChange,
  onSubmit,
  onProviderChange,
  onFilesSelected,
  onRemoveAttachment,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onToggleMessageExpand,
  onToggleMessageSave,
  onToggleOriginalSave,
  onRequestSummaryMode,
  onRetryMessage,
  onReadingSpeedChange,
  onCollapse,
  onMinimize,
  onOpenSettings,
  voiceInputState,
  onToggleVoiceInput,
  onStopVoiceInput,
  onCancelVoiceInput,
  onDismissVoiceError,
  playbackState,
  onPlayLatest,
  onPausePlayback,
  onResumePlayback,
  onStopPlayback,
  onReplayPlayback,
  onReadingModeChange,
  onToggleSpeakMessage,
  onEmptySubmitAttempt,
  onDismissNotice,
  isDesktop = false,
  focusSignal = 0,
  onCloseWindow,
}: ExpandedAssistantProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<HistoryTab>('all');
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const savedSet = new Set(savedMessageIds);
  const savedOriginalSet = new Set(savedOriginalIds);
  const totalSavedCount = new Set([...savedMessageIds, ...savedOriginalIds]).size;
  const tabFilteredConversations =
    activeTab === 'saved'
      ? conversations.filter((conv) =>
          conv.messages.some((msg) => savedSet.has(msg.id) || savedOriginalSet.has(msg.id))
        )
      : conversations;
  const filteredConversations = filterConversations(tabFilteredConversations, searchQuery);
  const latestAssistant = getLatestAssistantMessage(activeConversation);
  const latestActiveSummary = getActiveSummary(latestAssistant?.response);
  const messageCount = activeConversation?.messages.length ?? 0;
  const activeProviderMeta = getProviderById(providerId);
  const activeLiveStatus = isLiveProviderId(providerId) ? providerStatuses[providerId] : undefined;
  const emptyModeLabel = isLiveProviderId(providerId)
    ? activeLiveStatus?.configured
      ? `Live mode · ${activeProviderMeta.vendor} · ${activeLiveStatus.model}`
      : `${activeProviderMeta.vendor} · API key required in Settings`
    : 'Demonstration mode · Sample responses only';

  useEffect(() => {
    if (messageCount > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeConversation?.id, messageCount]);

  return (
    <main
      data-testid="expanded-assistant"
      aria-label="AUDIO expanded assistant workspace"
      className={`${
        isDesktop
          ? 'fixed inset-0 rounded-xl border'
          : 'fixed inset-0 md:inset-5 lg:inset-7 mx-auto max-w-[1260px] md:rounded-xl border-0 md:border'
      } z-20 flex flex-col border-[var(--audio-border-strong)]/55 bg-[var(--audio-surface)] audio-window-shadow overflow-hidden`}
    >
      <header className="app-drag-region flex items-center justify-between gap-3 px-3.5 sm:px-5 h-14 border-b border-[var(--audio-border)] bg-[var(--audio-surface)] shrink-0">
        <div className="app-no-drag flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Hide conversation history' : 'Show conversation history'}
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? 'Hide history' : 'Show history'}
            className="hidden md:flex w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] items-center justify-center audio-panel-transition shrink-0"
          >
            <PanelLeft size={16} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open conversation history"
            title="Open history"
            className="flex md:hidden w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] items-center justify-center audio-panel-transition shrink-0"
          >
            <PanelLeft size={16} strokeWidth={1.6} />
          </button>

          {!sidebarOpen && (
            <button
              type="button"
              onClick={onNewConversation}
              aria-label="Start new inquiry"
              title="New inquiry"
              className="hidden md:inline-flex items-center gap-1 px-2.5 h-8 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[12px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
            >
              <Plus size={13} strokeWidth={1.7} />
              <span>New</span>
            </button>
          )}

          <BrandMark compact />
        </div>

        <div className="hidden sm:flex items-center justify-center min-w-0">
          <span className="text-[12.5px] text-[var(--audio-ink-secondary)] truncate max-w-[340px]">
            {activeConversation ? activeConversation.title : 'Intelligence, without the noise.'}
          </span>
        </div>

        <div className="app-no-drag flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:block mr-1">
            <ProviderSelector
              value={providerId}
              onChange={onProviderChange}
              providerStatuses={providerStatuses}
              direction="down"
              align="right"
            />
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <Settings size={15} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize assistant"
            title="Minimize"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <Minus size={15} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse to compact floating panel"
            title="Compact mode"
            className="ml-0.5 inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[12px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
          >
            <Minimize2 size={12.5} strokeWidth={1.6} />
            <span className="hidden sm:inline">Compact</span>
          </button>

          {isDesktop && onCloseWindow && (
            <button
              type="button"
              onClick={onCloseWindow}
              aria-label="Close window"
              title="Close to tray"
              className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
            >
              <X size={15} strokeWidth={1.6} />
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 relative overflow-x-hidden">
        {sidebarOpen && (
          <div className="hidden md:block w-[284px] shrink-0 h-full">
            <HistorySidebar
              conversations={filteredConversations}
              activeId={activeConversation?.id ?? null}
              activeTab={activeTab}
              savedCount={totalSavedCount}
              searchQuery={searchQuery}
              onTabChange={setActiveTab}
              onSearchChange={setSearchQuery}
              onSelectConversation={onSelectConversation}
              onNewConversation={onNewConversation}
              onDeleteConversation={onDeleteConversation}
              onCollapseDesktop={() => setSidebarOpen(false)}
            />
          </div>
        )}

        {mobileDrawerOpen && (
          <div
            className="fixed inset-0 z-40 md:hidden bg-[#171614]/35 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <div
              className="w-[290px] max-w-[86vw] h-full bg-[var(--audio-surface)] audio-window-shadow"
              onClick={(event) => event.stopPropagation()}
            >
              <HistorySidebar
                conversations={filteredConversations}
                activeId={activeConversation?.id ?? null}
                activeTab={activeTab}
                savedCount={totalSavedCount}
                searchQuery={searchQuery}
                onTabChange={setActiveTab}
                onSearchChange={setSearchQuery}
                onSelectConversation={onSelectConversation}
                onNewConversation={onNewConversation}
                onDeleteConversation={onDeleteConversation}
                isMobileDrawer
                onCloseDrawer={() => setMobileDrawerOpen(false)}
              />
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--audio-surface)]">
          <div className="flex-1 overflow-y-auto audio-scroll px-5 sm:px-10 lg:px-14 py-8">
            <div className="mx-auto max-w-[720px]">
              {!activeConversation || activeConversation.messages.length === 0 ? (
                <div className="py-10 sm:py-16 space-y-8">
                  <div className="space-y-3">
                    <p className="text-[12px] text-[var(--audio-ink-muted)]">
                      {emptyModeLabel}
                    </p>
                    <h1
                      className="audio-serif text-[38px] sm:text-[46px] font-medium text-[var(--audio-ink)] leading-[1.08] tracking-[-0.015em]"
                      style={{ textWrap: 'balance' }}
                    >
                      Intelligence, without the noise.
                    </h1>
                    <p className="text-[15px] text-[var(--audio-ink-secondary)] leading-[1.7] max-w-[54ch]">
                      Ask a question below to preview AUDIO’s summary-first reading layout. Every answer opens with a concise thesis and expands only when you want depth.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--audio-border)] divide-y divide-[var(--audio-border)]/70">
                    {STARTER_PROMPTS.map((starter) => (
                      <button
                        key={starter.id}
                        type="button"
                        onClick={() => onSubmit(starter.prompt)}
                        className="w-full py-4 text-left flex items-baseline justify-between gap-4 group audio-panel-transition"
                      >
                        <div className="min-w-0">
                          <span className="text-[12px] font-medium text-[var(--audio-accent)] block mb-1">
                            {starter.label}
                          </span>
                          <span className="audio-serif text-[21px] text-[var(--audio-ink)] group-hover:text-[var(--audio-accent)] audio-panel-transition leading-snug">
                            {starter.prompt}
                          </span>
                        </div>
                        <span className="text-[12px] text-[var(--audio-ink-muted)] group-hover:text-[var(--audio-ink)] shrink-0">
                          Preview
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  {activeConversation.messages.map((message, index) => (
                    <AnswerEntry
                      key={message.id}
                      message={message}
                      isExpanded={Boolean(expandedMessageIds[message.id])}
                      isSaved={savedSet.has(message.id)}
                      isOriginalSaved={savedOriginalSet.has(message.id)}
                      summarizingMode={summarizingByMessage[message.id] ?? null}
                      summaryError={summaryErrorsByMessage[message.id] ?? null}
                      playbackState={playbackState}
                      onToggleSpeakMessage={onToggleSpeakMessage}
                      onStopSpeaking={onStopPlayback}
                      onToggleExpand={onToggleMessageExpand}
                      onToggleSave={onToggleMessageSave}
                      onToggleSaveOriginal={onToggleOriginalSave}
                      onRequestSummaryMode={onRequestSummaryMode}
                      onRetry={onRetryMessage}
                      onOpenSettings={onOpenSettings}
                      readingScale={preferences.readingScale}
                      isLast={index === activeConversation.messages.length - 1}
                    />
                  ))}
                  <div ref={scrollEndRef} />
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-[var(--audio-border)] bg-[var(--audio-surface)] px-4 sm:px-8 lg:px-14 pt-3.5 pb-4 shrink-0">
            <div className="mx-auto max-w-[720px] space-y-2.5">
              {notice && <InlineNoticeBar notice={notice} onDismiss={onDismissNotice} />}

              {latestAssistant?.response && (
                <AudioPlaybackBar
                  title={activeConversation?.title ?? 'Current response'}
                  targetMessageId={latestAssistant.id}
                  durationSeconds={
                    latestActiveSummary?.estimatedDurationSeconds ??
                    latestAssistant.response.audioDurationSeconds
                  }
                  speed={preferences.readingSpeed}
                  playbackState={playbackState}
                  readingMode={preferences.speechReadingMode}
                  onReadingModeChange={onReadingModeChange}
                  onSpeedChange={onReadingSpeedChange}
                  onPlay={onPlayLatest}
                  onPause={onPausePlayback}
                  onResume={onResumePlayback}
                  onStop={onStopPlayback}
                  onReplay={onReplayPlayback}
                />
              )}

              <Composer
                value={inputValue}
                onChange={onInputChange}
                onSubmit={onSubmit}
                providerId={providerId}
                onProviderChange={onProviderChange}
                attachments={attachments}
                onFilesSelected={onFilesSelected}
                onRemoveAttachment={onRemoveAttachment}
                voiceInputState={voiceInputState}
                onToggleVoiceInput={onToggleVoiceInput}
                onStopVoiceInput={onStopVoiceInput}
                onCancelVoiceInput={onCancelVoiceInput}
                onDismissVoiceError={onDismissVoiceError}
                onEmptySubmitAttempt={onEmptySubmitAttempt}
                disabled={isLoading}
                showProviderSelector={true}
                providerStatuses={providerStatuses}
                providerClassName="sm:hidden"
                providerDirection="up"
                focusSignal={focusSignal}
                placeholder="Continue the inquiry or ask something new…"
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
