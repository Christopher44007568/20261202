import { describe, expect, it } from 'vitest';
import {
  createClock,
  formatClock,
  formatDuration,
  getVirtualMs,
  pauseClock,
  resumeClock,
} from '../src/core/clock';

describe('virtual clock', () => {
  it('starts paused at zero', () => {
    const clock = createClock();
    expect(clock.status).toBe('paused');
    expect(getVirtualMs(clock, 10_000)).toBe(0);
  });

  it('only advances virtual time while running', () => {
    let clock = createClock();
    clock = resumeClock(clock, 1_000);
    expect(getVirtualMs(clock, 2_500)).toBe(1_500);

    clock = pauseClock(clock, 3_000);
    expect(clock.status).toBe('paused');
    expect(getVirtualMs(clock, 9_999)).toBe(2_000);

    clock = resumeClock(clock, 10_000);
    expect(getVirtualMs(clock, 12_000)).toBe(4_000);
  });

  it('ignores redundant pause/resume calls', () => {
    let clock = createClock();
    expect(pauseClock(clock, 500)).toBe(clock);
    clock = resumeClock(clock, 0);
    expect(resumeClock(clock, 100)).toBe(clock);
  });

  it('formats durations and clock values', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65_000)).toBe('01:05');
    expect(formatDuration(3_725_000)).toBe('01:02:05');
    expect(formatClock(12_345)).toBe('00:12.3');
  });
});
