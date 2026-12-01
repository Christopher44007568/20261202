import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReplayPlayer, type ReplaySnapshot } from '../src/core/replay';
import { appendEvent, createSession } from '../src/core/recorder';
import { resumeClock } from '../src/core/clock';
import type { SessionEvent, SessionState } from '../src/core/types';

function buildSession(): SessionState {
  let session = createSession('S', 0);
  session = { ...session, clock: resumeClock(session.clock, 0) };
  session = appendEvent(session, { type: 'note', text: 'e0' }, 1_000);
  session = appendEvent(session, { type: 'observation', text: 'e1' }, 2_000);
  session = appendEvent(session, { type: 'failure', text: 'e2' }, 3_000);
  session = appendEvent(session, { type: 'note', text: 'e3' }, 4_000);
  return session;
}

describe('replay player', () => {
  afterEach(() => vi.useRealTimers());

  it('starts before the first event and reports visible/upcoming split', () => {
    const session = buildSession();
    const player = new ReplayPlayer(session.events, () => {});
    const snapshot = player.getSnapshot();
    expect(snapshot.cursorIndex).toBe(-1);
    expect(snapshot.visibleEvents).toHaveLength(0);
    expect(snapshot.upcomingEvents).toHaveLength(4);
    expect(snapshot.phase).toBe('idle');
    player.destroy();
  });

  it('seeks to an event while preserving every later event', () => {
    const session = buildSession();
    const player = new ReplayPlayer(session.events, () => {});
    player.seekToEvent(1);
    const snapshot = player.getSnapshot();
    expect(snapshot.cursorIndex).toBe(1);
    expect(snapshot.positionMs).toBe(2_000);
    expect(snapshot.visibleEvents.map((event) => event.seq)).toEqual([0, 1]);
    expect(snapshot.upcomingEvents.map((event) => event.seq)).toEqual([2, 3]);
    player.destroy();
  });

  it('keeps unplayed events when recording continues after seek', () => {
    const session = buildSession();
    const originalEvents: SessionEvent[] = [...session.events];
    const player = new ReplayPlayer(session.events, () => {});
    player.seekToEvent(1);

    // Recording continues: append-only log keeps all four prior events.
    let continued = appendEvent(session, { type: 'note', text: '新事件' }, 5_000);
    expect(continued.events).toHaveLength(5);
    expect(continued.events.slice(0, 4)).toEqual(originalEvents);

    // Re-syncing the player surfaces the new event in the upcoming list,
    // and the head remains positioned on the sought event.
    player.setEvents(continued.events);
    const snapshot = player.getSnapshot();
    expect(snapshot.cursorIndex).toBe(1);
    expect(snapshot.upcomingEvents.map((event) => event.seq)).toEqual([2, 3, 4]);
    player.destroy();
    continued = appendEvent(continued, { type: 'note' }, 6_000);
    expect(continued.events.map((event) => event.seq)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('steps forward and backward without mutating events', () => {
    const session = buildSession();
    const player = new ReplayPlayer(session.events, () => {});
    player.stepForward();
    expect(player.getSnapshot().cursorIndex).toBe(0);
    player.stepForward();
    expect(player.getSnapshot().cursorIndex).toBe(1);
    player.stepBackward();
    expect(player.getSnapshot().cursorIndex).toBe(0);
    expect(player.getSnapshot().visibleEvents).toHaveLength(1);
    player.destroy();
  });

  it('advances with wall time while playing and stops at the end', () => {
    vi.useFakeTimers();
    const session = buildSession();
    const snapshots: ReplaySnapshot[] = [];
    const player = new ReplayPlayer(
      session.events,
      (snapshot) => snapshots.push(snapshot),
      () => Date.now(),
    );
    player.play();
    vi.advanceTimersByTime(3_200);
    const snapshot = player.getSnapshot();
    expect(snapshot.phase).toBe('playing');
    expect(snapshot.positionMs).toBeGreaterThanOrEqual(3_000);
    expect(snapshot.cursorIndex).toBeGreaterThanOrEqual(2);

    vi.advanceTimersByTime(5_000);
    expect(player.getSnapshot().phase).toBe('finished');
    expect(player.getSnapshot().cursorIndex).toBe(3);
    expect(player.getSnapshot().upcomingEvents).toHaveLength(0);
    player.destroy();
  });

  it('supports an empty event list without throwing', () => {
    const player = new ReplayPlayer([], () => {});
    expect(player.getSnapshot().cursorIndex).toBe(-1);
    player.play();
    expect(player.getSnapshot().phase).toBe('idle');
    player.seekToTime(100);
    player.destroy();
  });

  it('steps through events recorded at the same paused timestamp', () => {
    const session = buildSession();
    const pausedEvents = session.events.map((event) => ({ ...event, clockMs: 0 }));
    const player = new ReplayPlayer(pausedEvents, () => {});
    expect(player.getSnapshot().cursorIndex).toBe(-1);
    player.stepForward();
    expect(player.getSnapshot().cursorIndex).toBe(0);
    player.stepForward();
    expect(player.getSnapshot().cursorIndex).toBe(1);
    player.stepBackward();
    expect(player.getSnapshot().cursorIndex).toBe(0);
    player.reset();
    expect(player.getSnapshot().cursorIndex).toBe(-1);
    player.stepBackward();
    expect(player.getSnapshot().cursorIndex).toBe(-1);
    player.destroy();
  });

  it('seeks by seq even when several events share one timestamp', () => {
    const session = buildSession();
    const pausedEvents = session.events.map((event) => ({ ...event, clockMs: 0 }));
    const player = new ReplayPlayer(pausedEvents, () => {});
    player.seekToSeq(2);
    const snapshot = player.getSnapshot();
    expect(snapshot.cursorIndex).toBe(2);
    expect(snapshot.visibleEvents.map((event) => event.seq)).toEqual([0, 1, 2]);
    expect(snapshot.upcomingEvents.map((event) => event.seq)).toEqual([3]);
    player.destroy();
  });
});
