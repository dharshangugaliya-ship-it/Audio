import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  clampPanelPosition,
  computeCenteredPosition,
  computeCompactPanelWidth,
} from '../lib/panelGeometry';
import type { PanelPosition } from '../types/audio';

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
}

export function useDraggableCompactPanel(isVisible: boolean) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const hasDraggedRef = useRef(false);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 900 : window.innerHeight,
  }));

  const panelWidth = computeCompactPanelWidth(viewport.width);

  const [position, setPosition] = useState<PanelPosition>(() =>
    computeCenteredPosition(
      { width: computeCompactPanelWidth(viewport.width), height: 140 },
      viewport,
      0.42
    )
  );

  useEffect(() => {
    function handleResize() {
      const nextViewport = { width: window.innerWidth, height: window.innerHeight };
      setViewport(nextViewport);

      const measuredHeight = panelRef.current?.offsetHeight ?? 140;
      const nextWidth = computeCompactPanelWidth(nextViewport.width);

      setPosition((prev) => {
        if (!hasDraggedRef.current) {
          return computeCenteredPosition(
            { width: nextWidth, height: measuredHeight },
            nextViewport,
            0.42
          );
        }
        return clampPanelPosition(prev, { width: nextWidth, height: measuredHeight }, nextViewport);
      });
    }

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      const measuredHeight = panelRef.current?.offsetHeight ?? 140;
      setPosition((prev) =>
        hasDraggedRef.current
          ? clampPanelPosition(prev, { width: panelWidth, height: measuredHeight }, viewport)
          : computeCenteredPosition({ width: panelWidth, height: measuredHeight }, viewport, 0.42)
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isVisible, panelWidth, viewport]);

  const handleDragStart = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 && event.pointerType === 'mouse') {
        return;
      }
      const el = panelRef.current;
      if (!el) {
        return;
      }
      const rect = el.getBoundingClientRect();
      dragRef.current = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    []
  );

  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) {
        return;
      }
      const measuredWidth = panelRef.current?.offsetWidth ?? panelWidth;
      const measuredHeight = panelRef.current?.offsetHeight ?? 140;
      hasDraggedRef.current = true;

      setPosition(
        clampPanelPosition(
          {
            x: event.clientX - drag.offsetX,
            y: event.clientY - drag.offsetY,
          },
          { width: measuredWidth, height: measuredHeight },
          { width: window.innerWidth, height: window.innerHeight }
        )
      );
    }

    function handlePointerEnd(event: PointerEvent) {
      if (dragRef.current && event.pointerId === dragRef.current.pointerId) {
        dragRef.current = null;
      }
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [panelWidth]);

  return {
    panelRef,
    panelWidth,
    position,
    handleDragStart,
  };
}

export function useDraggableMinimizedBar() {
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number } | null>(null);

  const handleDragStart = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    const bar = event.currentTarget.closest('[data-testid="minimized-bar"]') as HTMLElement | null;
    if (!bar) {
      return;
    }
    const rect = bar.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, []);

  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) {
        return;
      }
      setPosition(
        clampPanelPosition(
          {
            x: event.clientX - drag.offsetX,
            y: event.clientY - drag.offsetY,
          },
          { width: 290, height: 50 },
          { width: window.innerWidth, height: window.innerHeight }
        )
      );
    }

    function handlePointerEnd(event: PointerEvent) {
      if (dragRef.current && event.pointerId === dragRef.current.pointerId) {
        dragRef.current = null;
      }
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  return { position, handleDragStart };
}
