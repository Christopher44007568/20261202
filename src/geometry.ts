import type { Rect } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function fitScale(
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 48,
): number {
  const availableWidth = Math.max(1, viewportWidth - padding * 2);
  const availableHeight = Math.max(1, viewportHeight - padding * 2);
  return Math.max(
    0.01,
    Math.min(availableWidth / imageWidth, availableHeight / imageHeight),
  );
}

export function normalizeRect(rect: Rect): Rect {
  const x = Math.min(rect.x, rect.x + rect.width);
  const y = Math.min(rect.y, rect.y + rect.height);
  return {
    x,
    y,
    width: Math.abs(rect.width),
    height: Math.abs(rect.height),
  };
}

export function clientToImage(
  clientX: number,
  clientY: number,
  imageRect: DOMRect,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } {
  const scaleX = imageWidth / Math.max(1, imageRect.width);
  const scaleY = imageHeight / Math.max(1, imageRect.height);
  return {
    x: (clientX - imageRect.left) * scaleX,
    y: (clientY - imageRect.top) * scaleY,
  };
}

export function roundTo(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function percentage(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}
