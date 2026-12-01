import type { ClockState } from './types';

/** Create a paused clock starting at virtual time 0. */
export function createClock(): ClockState {
  return { status: 'paused', baseMs: 0, segmentStartWall: null };
}

/** Current virtual time. Frozen while paused, advancing while running. */
export function getVirtualMs(clock: ClockState, nowWall: number): number {
  if (clock.status === 'paused' || clock.segmentStartWall === null) {
    return clock.baseMs;
  }
  return clock.baseMs + (nowWall - clock.segmentStartWall);
}

/** Freeze the clock; no-op when already paused. */
export function pauseClock(clock: ClockState, nowWall: number): ClockState {
  if (clock.status === 'paused' || clock.segmentStartWall === null) {
    return clock;
  }
  return {
    status: 'paused',
    baseMs: clock.baseMs + (nowWall - clock.segmentStartWall),
    segmentStartWall: null,
  };
}
/** Resume the clock; no-op when already running. */
export function resumeClock(clock: ClockState, nowWall: number): ClockState {
  if (clock.status === 'running') {
    return clock;
  }
  return { status: 'running', baseMs: clock.baseMs, segmentStartWall: nowWall };
}

export function isRunning(clock: ClockState): boolean {
  return clock.status === 'running';
}

/** Format milliseconds as mm:ss or hh:mm:ss. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Format milliseconds as mm:ss.t (tenths), used by the replay head. */
export function formatClock(ms: number): string {
  const tenths = Math.floor((Math.max(0, ms) % 1000) / 100);
  return `${formatDuration(ms)}.${tenths}`;
}
