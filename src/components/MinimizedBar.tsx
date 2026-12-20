import type { PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Maximize2, MessageSquare } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { PanelPosition } from '../types/audio';

interface MinimizedBarProps {
  position: PanelPosition | null;
  isDesktop?: boolean;
  onRestore: () => void;
  onExpand: () => void;
  onDragStart: (event: ReactPointerEvent<HTMLElement>) => void;
}

export function MinimizedBar({
  position,
  isDesktop = false,
  onRestore,
  onExpand,
  onDragStart,
}: MinimizedBarProps) {
  const style = !isDesktop && position
    ? { left: `${position.x}px`, top: `${position.y}px` }
    : undefined;

  return (
    <div
      data-testid="minimized-bar"
      style={style}
      className={`${
        isDesktop
          ? 'fixed inset-2 flex items-center justify-between'
          : position
            ? 'fixed flex items-center'
            : 'fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center'
      } z-30 gap-2 pl-2 pr-2 py-2 rounded-lg border border-[var(--audio-border-strong)]/60 bg-[var(--audio-surface)]/95 backdrop-blur-sm audio-window-shadow audio-panel-transition`}
    >
      <button
        type="button"
        onPointerDown={isDesktop ? undefined : onDragStart}
        aria-label="Drag minimized AUDIO bar"
        className={`${isDesktop ? 'app-drag-region' : ''} p-1.5 text-[var(--audio-ink-muted)] hover:text-[var(--audio-ink)] cursor-grab active:cursor-grabbing rounded`}
      >
        <GripVertical size={14} strokeWidth={1.6} />
      </button>

      <div className="pr-2 border-r border-[var(--audio-border)]">
        <BrandMark compact />
      </div>

      <button
        type="button"
        onClick={onRestore}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--audio-ink-secondary)] hover:text-[var(--audio-ink)] hover:bg-[var(--audio-surface-subtle)] audio-panel-transition whitespace-nowrap shrink-0"
      >
        <MessageSquare size={13} strokeWidth={1.6} />
        <span>Compact</span>
      </button>

      <button
        type="button"
        onClick={onExpand}
        aria-label="Expand AUDIO workspace"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--audio-ink)] text-[var(--audio-surface)] hover:opacity-90 audio-panel-transition whitespace-nowrap shrink-0"
      >
        <Maximize2 size={12} strokeWidth={1.6} />
        <span>Expand</span>
      </button>
    </div>
  );
}
