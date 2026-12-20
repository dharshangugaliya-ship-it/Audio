import { Bookmark, PanelLeftClose, Plus, Search, Trash2, X } from 'lucide-react';
import { formatShortDate } from '../lib/conversationUtils';
import { getProviderById } from '../services/ai';
import type { Conversation } from '../types/audio';

export type HistoryTab = 'all' | 'saved';

interface HistorySidebarProps {
  conversations: readonly Conversation[];
  activeId: string | null;
  activeTab: HistoryTab;
  savedCount: number;
  searchQuery: string;
  onTabChange: (tab: HistoryTab) => void;
  onSearchChange: (value: string) => void;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onCollapseDesktop?: () => void;
  isMobileDrawer?: boolean;
  onCloseDrawer?: () => void;
}

export function HistorySidebar({
  conversations,
  activeId,
  activeTab,
  savedCount,
  searchQuery,
  onTabChange,
  onSearchChange,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onCollapseDesktop,
  isMobileDrawer = false,
  onCloseDrawer,
}: HistorySidebarProps) {
  return (
    <aside
      aria-label="Conversation history"
      className="flex flex-col h-full w-full bg-[var(--audio-surface-subtle)]/55 border-r border-[var(--audio-border)]"
    >
      <div className="px-4 pt-4 pb-3 border-b border-[var(--audio-border)]/70 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onNewConversation();
            onCloseDrawer?.();
          }}
          className="inline-flex items-center justify-center gap-1.5 flex-1 px-3 py-2 rounded-md border border-[var(--audio-border-strong)]/65 bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[12.5px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
        >
          <Plus size={14} strokeWidth={1.7} />
          <span>New inquiry</span>
        </button>

        {!isMobileDrawer && onCollapseDesktop && (
          <button
            type="button"
            onClick={onCollapseDesktop}
            aria-label="Collapse conversation sidebar"
            title="Collapse sidebar"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-elevated)] flex items-center justify-center shrink-0 audio-panel-transition"
          >
            <PanelLeftClose size={15} strokeWidth={1.6} />
          </button>
        )}

        {isMobileDrawer && onCloseDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close history panel"
            className="w-8 h-8 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-elevated)] flex items-center justify-center shrink-0"
          >
            <X size={15} strokeWidth={1.6} />
          </button>
        )}
      </div>

      <div className="px-4 pt-3 pb-2 space-y-2.5">
        <div
          role="tablist"
          aria-label="Filter threads"
          className="grid grid-cols-2 p-0.5 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-subtle)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => onTabChange('all')}
            className={`px-2 py-1 rounded text-[12px] font-medium audio-panel-transition whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                : 'border border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
            }`}
          >
            All threads
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            onClick={() => onTabChange('saved')}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[12px] font-medium audio-panel-transition whitespace-nowrap ${
              activeTab === 'saved'
                ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                : 'border border-transparent text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)]'
            }`}
          >
            <Bookmark size={11} strokeWidth={1.7} />
            <span>Saved{savedCount > 0 ? ` (${savedCount})` : ''}</span>
          </button>
        </div>

        <div className="relative">
          <Search
            size={13}
            strokeWidth={1.6}
            aria-hidden="true"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--audio-ink-muted)] pointer-events-none"
          />
          <label htmlFor="audio-history-search" className="sr-only">
            Filter conversations
          </label>
          <input
            id="audio-history-search"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Filter history…"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-[var(--audio-border)]/80 bg-[var(--audio-surface-elevated)]/80 focus:border-[var(--audio-border-strong)] focus:outline-none text-[12.5px] text-[var(--audio-ink)] placeholder:text-[var(--audio-ink-muted)]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto audio-scroll px-2.5 pt-1 pb-4">
        <p className="px-2 pb-1.5 text-[11px] font-medium text-[var(--audio-ink-muted)]">
          {activeTab === 'saved' ? 'Threads with saved answers' : 'Recent threads'}
        </p>

        {conversations.length === 0 ? (
          <div className="px-2 py-8 text-center">
            <p className="text-[12.5px] text-[var(--audio-ink-muted)] leading-relaxed">
              {activeTab === 'saved'
                ? 'No saved answers yet. Use Save on any response to keep it here.'
                : searchQuery.trim()
                  ? 'No matching inquiries.'
                  : 'No saved threads yet.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conversation) => {
              const isActive = conversation.id === activeId;
              const provider = getProviderById(conversation.providerId);
              return (
                <li key={conversation.id} className="group relative flex items-start">
                  <button
                    type="button"
                    title={conversation.title}
                    onClick={() => {
                      onSelectConversation(conversation.id);
                      onCloseDrawer?.();
                    }}
                    className={`w-full text-left px-2.5 py-2.5 pr-8 rounded-md audio-panel-transition ${
                      isActive
                        ? 'bg-[var(--audio-surface-elevated)] text-[var(--audio-ink)] border border-[var(--audio-border)]'
                        : 'border border-transparent text-[var(--audio-ink-secondary)] hover:bg-[var(--audio-surface-elevated)]/60'
                    }`}
                  >
                    <p className="text-[13px] font-medium leading-[1.38] line-clamp-2 break-words">
                      {conversation.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--audio-ink-muted)] mt-1.5">
                      <span>{provider.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(conversation.updatedAt)}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteConversation(conversation.id);
                    }}
                    aria-label={`Remove "${conversation.title}"`}
                    className="absolute right-1.5 top-2 p-1.5 rounded text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] opacity-0 group-hover:opacity-100 focus:opacity-100 audio-panel-transition"
                  >
                    <Trash2 size={13} strokeWidth={1.6} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-4 py-3 border-t border-[var(--audio-border)]/70">
        <p className="text-[11px] text-[var(--audio-ink-muted)] whitespace-nowrap">
          Sample history · Stored locally
        </p>
      </div>
    </aside>
  );
}
