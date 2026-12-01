import { describe, expect, it } from 'vitest';
import type { ObservationEvent } from '../src/types';
import {
  buildDayView,
  getReplayProgress,
  nextSequenceTime,
  sortEvents,
} from '../src/lib/events';
import { formatDuration, safeDurationMs } from '../src/lib/time';

const DATE = '2026-12-02';

function observation(
  id: string,
  time: string,
  overrides: Partial<ObservationEvent> = {},
): ObservationEvent {
  return {
    id,
    date: DATE,
    occurredAt: `${DATE}T${time}+08:00`,
    recordedAt: `${DATE}T${time}+08:00`,
    title: `事件 ${id}`,
    detail: '',
    role: '现场指挥',
    category: '指挥调度',
    conclusion: '已确认',
    followUpStatus: '已闭环',
    ...overrides,
  };
}

describe('buildDayView', () => {
  it('sorts observations and numbers them from the current event set', () => {
    const events = [
      observation('c', '10:30:00'),
      observation('a', '10:00:00'),
      observation('b', '10:12:00'),
    ];

    const view = buildDayView(events, DATE);

    expect(view.entries.map((entry) => entry.event.id)).toEqual(['a', 'b', 'c']);
    expect(view.entries.map((entry) => entry.number)).toEqual([1, 2, 3]);
    expect(view.entries.map((entry) => entry.elapsedMs)).toEqual([
      0, 12 * 60_000, 30 * 60_000,
    ]);
    expect(view.totalDurationMs).toBe(30 * 60_000);
  });

  it('recalculates sequence numbers and total duration after deletion', () => {
    const events = [
      observation('a', '10:00:00'),
      observation('b', '10:10:00'),
      observation('c', '10:25:00'),
    ];
    expect(buildDayView(events, DATE).totalDurationMs).toBe(25 * 60_000);

    const afterDeleteFirst = buildDayView(events.slice(1), DATE);
    expect(afterDeleteFirst.entries.map((entry) => entry.number)).toEqual([1, 2]);
    expect(afterDeleteFirst.entries.map((entry) => entry.event.id)).toEqual([
      'b',
      'c',
    ]);
    expect(afterDeleteFirst.totalDurationMs).toBe(15 * 60_000);

    const afterDeleteLast = buildDayView(events.slice(0, 2), DATE);
    expect(afterDeleteLast.entries.map((entry) => entry.number)).toEqual([1, 2]);
    expect(afterDeleteLast.totalDurationMs).toBe(10 * 60_000);
  });

  it('never emits a negative duration when timestamps move backwards', () => {
    expect(safeDurationMs(1_000, 4_000)).toBe(0);
    expect(formatDuration(-90_000)).toBe('00:00:00');

    const view = buildDayView(
      [
        observation('late', '10:30:00'),
        observation('early', '10:00:00'),
      ],
      DATE,
    );
    expect(view.entries.every((entry) => entry.elapsedMs >= 0)).toBe(true);
    expect(view.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('clamps replay progress when the selected timestamp falls outside the day', () => {
    const start = `${DATE}T10:00:00+08:00`;
    const end = `${DATE}T11:00:00+08:00`;
    expect(getReplayProgress(`${DATE}T09:00:00+08:00`, start, end)).toBe(0);
    expect(getReplayProgress(`${DATE}T12:00:00+08:00`, start, end)).toBe(1);
  });

  it('ignores events from another day', () => {
    const view = buildDayView(
      [
        observation('today', '10:00:00'),
        observation('tomorrow', '09:00:00', { date: '2026-12-03' }),
      ],
      DATE,
    );
    expect(view.entries).toHaveLength(1);
    expect(view.totalDurationMs).toBe(0);
  });
});

describe('time sequencing', () => {
  it('places a new event at least one second after the latest event', () => {
    const events = [observation('a', '10:00:00')];
    const next = nextSequenceTime(events, `${DATE}T09:30:00+08:00`);
    expect(new Date(next).getTime()).toBe(
      new Date(`${DATE}T10:00:01+08:00`).getTime(),
    );
  });

  it('keeps stable ordering for duplicate timestamps', () => {
    const sorted = sortEvents([
      observation('b', '10:00:00'),
      observation('a', '10:00:00'),
    ]);
    expect(sorted.map((event) => event.id)).toEqual(['a', 'b']);
  });
});
