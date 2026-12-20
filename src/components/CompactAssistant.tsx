import type { PointerEvent as ReactPointerEvent } from 'react';
import { GripHorizontal, Maximize2, Minus, Settings, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { Composer } from './Composer';
import { InlineNoticeBar } from './InlineNoticeBar';
import type { LiveProviderId, ProviderId, ProviderStatusDTO } from '../services/ai';
import type { VoiceInputState } from '../services/voice';
import type { AttachmentMeta, InlineNotice, PanelPosition } from '../types/audio';

interface CompactAssistantProps {
  width: number;
  position: PanelPosition;
  inputValue: string;
  providerId: ProviderId;
  attachments: readonly AttachmentMeta[];
  notice: InlineNotice | null;
  isLoading: boolean;
  providerStatuses: Partial<Record<LiveProviderId, ProviderStatusDTO>>;
  onInputChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onProviderChange: (providerId: ProviderId) => void;
  onFilesSelected: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onExpand: () => void;
  onMinimize: () => void;
  onOpenSettings: () => void;
  voiceInputState: VoiceInputState;
  onToggleVoiceInput: () => void;
  onStopVoiceInput: () => void;
  onCancelVoiceInput: () => void;
  onDismissVoiceError: () => void;
  onEmptySubmitAttempt: () => void;
  onDismissNotice: () => void;
  onDragStart: (event: ReactPointerEvent<HTMLElement>) => void;
  panelRef: React.RefObject<HTMLDivElement | null>;
  isDesktop?: boolean;
  alwaysOnTop?: boolean;
  focusSignal?: number;
  onCloseWindow?: () => void;
}

export function CompactAssistant({
  width,
  position,
  inputValue,
  providerId,
  attachments,
  notice,
  isLoading,
  providerStatuses,
  onInputChange,
  onSubmit,
  onProviderChange,
  onFilesSelected,
  onRemoveAttachment,
  onExpand,
  onMinimize,
  onOpenSettings,
  voiceInputState,
  onToggleVoiceInput,
  onStopVoiceInput,
  onCancelVoiceInput,
  onDismissVoiceError,
  onEmptySubmitAttempt,
  onDismissNotice,
  onDragStart,
  panelRef,
  isDesktop = false,
  alwaysOnTop = true,
  focusSignal = 0,
  onCloseWindow,
}: CompactAssistantProps) {
  return (
    <section
      ref={panelRef}
      data-testid="compact-assistant"
      data-electron-always-on-top={alwaysOnTop ? 'true' : 'false'}
      aria-label="AUDIO compact assistant"
      style={
        isDesktop
          ? undefined
          : {
              left: `${position.x}px`,
              top: `${position.y}px`,
              width: `${width}px`,
            }
      }
      className={`${
        isDesktop ? 'fixed inset-2 flex flex-col' : 'fixed'
      } z-20 rounded-xl border border-[var(--audio-border-strong)]/55 bg-[var(--audio-surface)]/98 backdrop-blur-md audio-window-shadow overflow-visible`}
    >
      <header
        data-testid="compact-drag-handle"
        onPointerDown={isDesktop ? undefined : onDragStart}
        className="app-drag-region flex items-center justify-between gap-3 px-3.5 py-2 border-b border-[var(--audio-border)]/75 cursor-grab active:cursor-grabbing select-none rounded-t-xl"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
            className="text-[var(--audio-ink-muted)] shrink-0"
          />
          <BrandMark compact />
        </div>

        <div
          className="app-no-drag flex items-center gap-1 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="w-7 h-7 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <Settings size={14} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize assistant"
            title="Minimize"
            className="w-7 h-7 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
          >
            <Minus size={14} strokeWidth={1.6} />
          </button>

          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand assistant"
            title="Expand"
            className="ml-0.5 inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md border border-[var(--audio-border)] bg-[var(--audio-surface-elevated)] hover:border-[var(--audio-ink)] text-[11.5px] font-medium text-[var(--audio-ink)] audio-panel-transition whitespace-nowrap shrink-0"
          >
            <Maximize2 size={12} strokeWidth={1.6} />
            <span className="hidden sm:inline">Expand</span>
          </button>

          {isDesktop && onCloseWindow && (
            <button
              type="button"
              onClick={onCloseWindow}
              aria-label="Close window"
              title="Close to tray"
              className="w-7 h-7 rounded-md text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] flex items-center justify-center audio-panel-transition"
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          )}
        </div>
      </header>

      <div className="app-no-drag p-3 space-y-2.5">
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
          providerStatuses={providerStatuses}
          disabled={isLoading}
          placeholder="Ask AUDIO…"
          providerDirection="down"
          focusSignal={focusSignal}
          compact
        />

        {notice && <InlineNoticeBar notice={notice} onDismiss={onDismissNotice} />}
      </div>
    </section>
  );
}
