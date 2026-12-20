import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPanelPosition,
  computeCenteredPosition,
  computeCompactPanelWidth,
  isSmallViewport,
} from './panelGeometry';

test('clampPanelPosition keeps panel inside desktop viewport bounds', () => {
  const viewport = { width: 1440, height: 900 };
  const panel = { width: 660, height: 260 };

  assert.deepEqual(clampPanelPosition({ x: -120, y: -40 }, panel, viewport), { x: 16, y: 16 });
  assert.deepEqual(clampPanelPosition({ x: 1200, y: 800 }, panel, viewport), { x: 764, y: 624 });
  assert.deepEqual(clampPanelPosition({ x: 320, y: 200 }, panel, viewport), { x: 320, y: 200 });
});

test('clampPanelPosition handles panels taller or wider than viewport gracefully', () => {
  const viewport = { width: 390, height: 500 };
  const panel = { width: 660, height: 600 };
  assert.deepEqual(clampPanelPosition({ x: 50, y: 50 }, panel, viewport), { x: 16, y: 16 });
});

test('computeCenteredPosition places compact panel horizontally centered with vertical bias', () => {
  const pos = computeCenteredPosition({ width: 640, height: 260 }, { width: 1440, height: 900 }, 0.44);
  assert.equal(pos.x, 400);
  assert.equal(pos.y, 282);
});

test('computeCompactPanelWidth shrinks smoothly for narrow viewports', () => {
  assert.equal(computeCompactPanelWidth(1440), 600);
  assert.equal(computeCompactPanelWidth(390), 358);
  assert.equal(isSmallViewport(390), true);
  assert.equal(isSmallViewport(1024), false);
});
