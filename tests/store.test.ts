import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventDraft } from '../src/types';
import { ObservationStore } from '../src/lib/store';
import { buildDayView } from '../src/lib/events';
import { localDate } from '../src/lib/time';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function draft(occurredAt: string): EventDraft {
  return {
    title: '新增观察',
    detail: '现场情况稳定',
    role: '安全评估',
    category: '安全警戒',
    conclusion: '已完成复核',
    followUpStatus: '已闭环',
    occurredAt,
  };
}

describe('ObservationStore monotonic clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T10:00:00+08:00'));
    vi.stubGlobal('localStorage', new MemoryStorage());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps event times monotonic when the wall clock is rolled back', () => {
    const store = new ObservationStore();
    const date = localDate(new Date('2026-12-02T10:00:00+08:00'));
    const latestBefore = [...store.eventsForDate(date)].sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    )[0];
    expect(latestBefore).toBeDefined();

    vi.setSystemTime(new Date('2026-12-02T08:00:00+08:00'));
    const created = store.addEvent(
      date,
      draft('2026-12-02T08:00:00+08:00'),
    );

    expect(store.clockWasAdjusted).toBe(true);
    expect(new Date(created.occurredAt).getTime()).toBeGreaterThan(
      new Date(latestBefore!.occurredAt).getTime(),
    );
    const view = buildDayView(store.eventsForDate(date), date);
    expect(view.totalDurationMs).toBeGreaterThanOrEqual(0);
    expect(view.entries.every((entry) => entry.elapsedMs >= 0)).toBe(true);
  });

  it('renumbers events after an event is deleted', () => {
    const store = new ObservationStore();
    const date = localDate(new Date('2026-12-02T10:00:00+08:00'));
    const original = buildDayView(store.eventsForDate(date), date);
    const target = original.entries[1];
    expect(target).toBeDefined();

    store.deleteEvent(target!.event.id);
    const updated = buildDayView(store.eventsForDate(date), date);

    expect(updated.entries.map((entry) => entry.number)).toEqual(
      updated.entries.map((_, index) => index + 1),
    );
    expect(updated.entries.some((entry) => entry.event.id === target!.event.id)).toBe(
      false,
    );
  });
});
