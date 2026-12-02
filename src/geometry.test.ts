import { describe, expect, it } from 'vitest';
import {
  clientToImage,
  fitScale,
  normalizeRect,
  roundTo,
} from './geometry';

function imageRect(
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

describe('coordinate mapping', () => {
  it('fits images while preserving aspect ratio', () => {
    const scale = fitScale(1600, 1000, 1200, 800, 40);
    expect(scale).toBeCloseTo(0.7);
    expect(1600 * scale).toBeLessThanOrEqual(1120);
    expect(1000 * scale).toBeLessThanOrEqual(720);
  });

  it('maps client coordinates back to original pixel coordinates', () => {
    const rect = imageRect(120, 80, 600, 400);
    expect(clientToImage(420, 280, rect, 1200, 800)).toEqual({
      x: 600,
      y: 400,
    });
    expect(clientToImage(120, 80, rect, 1200, 800)).toEqual({ x: 0, y: 0 });
    expect(clientToImage(720, 480, rect, 1200, 800)).toEqual({
      x: 1200,
      y: 800,
    });
  });

  it.each([
    [1920, 1080],
    [1366, 768],
    [390, 844],
  ])('keeps annotation error below 1px at %ix%i', (width, height) => {
    const imageWidth = 1200;
    const imageHeight = 800;
    const scale = fitScale(imageWidth, imageHeight, width - 300, height - 100);
    const renderedWidth = imageWidth * scale;
    const renderedHeight = imageHeight * scale;
    const rect = imageRect(300, 80, renderedWidth, renderedHeight);
    const annotation = { x: 173.25, y: 291.75 };
    const client = {
      x: rect.left + annotation.x * scale,
      y: rect.top + annotation.y * scale,
    };
    const mapped = clientToImage(
      client.x,
      client.y,
      rect,
      imageWidth,
      imageHeight,
    );
    expect(Math.abs(mapped.x - annotation.x)).toBeLessThan(1);
    expect(Math.abs(mapped.y - annotation.y)).toBeLessThan(1);
  });
});

describe('rectangle correction', () => {
  it('normalizes drags in every direction', () => {
    expect(
      normalizeRect({ x: 20, y: 30, width: -10, height: -5 }),
    ).toEqual({ x: 10, y: 25, width: 10, height: 5 });
  });

  it('rounds storage values without losing subpixel precision', () => {
    expect(roundTo(123.4567)).toBe(123.46);
  });
});
