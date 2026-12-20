import type { PanelPosition } from '../types/audio';

export interface Size {
  width: number;
  height: number;
}

export const DEFAULT_PANEL_MARGIN = 16;

export function clampPanelPosition(
  position: PanelPosition,
  panelSize: Size,
  viewport: Size,
  margin: number = DEFAULT_PANEL_MARGIN
): PanelPosition {
  const maxX = Math.max(margin, viewport.width - panelSize.width - margin);
  const maxY = Math.max(margin, viewport.height - panelSize.height - margin);

  return {
    x: Math.round(Math.min(Math.max(margin, position.x), maxX)),
    y: Math.round(Math.min(Math.max(margin, position.y), maxY)),
  };
}

export function computeCenteredPosition(
  panelSize: Size,
  viewport: Size,
  verticalBias: number = 0.44,
  margin: number = DEFAULT_PANEL_MARGIN
): PanelPosition {
  const rawX = (viewport.width - panelSize.width) / 2;
  const rawY = (viewport.height - panelSize.height) * verticalBias;
  return clampPanelPosition({ x: rawX, y: rawY }, panelSize, viewport, margin);
}

export function computeCompactPanelWidth(viewportWidth: number, margin: number = DEFAULT_PANEL_MARGIN): number {
  const preferred = 600;
  return Math.max(280, Math.min(preferred, viewportWidth - margin * 2));
}

export function isSmallViewport(viewportWidth: number): boolean {
  return viewportWidth < 768;
}
