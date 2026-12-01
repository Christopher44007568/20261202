import { describe, expect, it } from 'vitest';
import { pauseClock, resumeClock } from '../src/core/clock';
import {
  addParticipant,
  appendEvent,
  computeTaskDurations,
  createSession,
  switchParticipant,
} from '../src/core/recorder';

describe('recorder session', () => {
  it('creates a session with one participant and a paused clock', () => {
    const session = createSession('冒烟测试', 0);
    expect(session.participants).toHaveLength(1);
    expect(session.activeParticipantId).toBe(session.participants[0]!.id);
    expect(session.clock.status).toBe('paused');
    expect(session.events).toEqual([]);
  });

  it('appends events with monotonic seq and virtual timestamps', () => {
    let session = createSession('S', 0);
    session = { ...session, clock: resumeClock(session.clock, 0) };
    session = appendEvent(session, { type: 'note', text: '第一条' }, 1_000);
    session = appendEvent(session, { type: 'observation', text: '观察' }, 2_500);
    expect(session.events.map((event) => event.seq)).toEqual([0, 1]);
    expect(session.events[0]!.clockMs).toBe(1_000);
    expect(session.events[1]!.clockMs).toBe(2_500);
    expect(session.nextSeq).toBe(2);
  });

  it('excludes paused time from task durations', () => {
    let session = createSession('S', 0);
    session = { ...session, clock: resumeClock(session.clock, 0) };
    session = appendEvent(
      session,
      { type: 'task-start', taskName: '注册账号' },
      0,
    );
    session = { ...session, clock: pauseClock(session.clock, 3_000) };
    session = { ...session, clock: resumeClock(session.clock, 10_000) };
    session = appendEvent(
      session,
      { type: 'task-end', taskName: '注册账号' },
      12_000,
    );
    const durations = computeTaskDurations(session, session.events.at(-1)!.clockMs);
    expect(durations).toHaveLength(1);
    expect(durations[0]!.durationMs).toBe(5_000);
  });

  it('reports open tasks against the current virtual time', () => {
    let session = createSession('S', 0);
    session = { ...session, clock: resumeClock(session.clock, 0) };
    session = appendEvent(session, { type: 'task-start', taskName: 'T' }, 0);
    const durations = computeTaskDurations(session, 4_000);
    expect(durations[0]!.openSinceMs).toBe(0);
    expect(durations[0]!.currentMs).toBe(4_000);
  });

  it('switches participants and tags new events without touching the clock', () => {
    let session = createSession('S', 0);
    const firstId = session.activeParticipantId!;
    session = { ...session, clock: resumeClock(session.clock, 0) };
    session = appendEvent(session, { type: 'note', text: '被试一' }, 500);

    const added = addParticipant(session, '第二位', 1_000);
    session = added.session;
    session = switchParticipant(session, added.participant.id, 1_000);
    expect(session.activeParticipantId).toBe(added.participant.id);
    expect(session.clock.status).toBe('running');

    session = appendEvent(session, { type: 'failure', text: '找不到按钮' }, 2_000);
    expect(session.events[1]!.participantId).toBe(added.participant.id);
    expect(session.events[0]!.participantId).toBe(firstId);
  });

  it('keeps per-participant task durations separate', () => {
    let session = createSession('S', 0);
    const firstId = session.activeParticipantId!;
    session = { ...session, clock: resumeClock(session.clock, 0) };
    session = appendEvent(session, { type: 'task-start', taskName: 'T' }, 0);
    session = appendEvent(session, { type: 'task-end', taskName: 'T' }, 1_000);
    const added = addParticipant(session, 'P2', 2_000);
    session = switchParticipant(added.session, added.participant.id, 2_000);
    session = appendEvent(session, { type: 'task-start', taskName: 'T' }, 2_000);
    session = appendEvent(session, { type: 'task-end', taskName: 'T' }, 5_000);

    const durations = computeTaskDurations(session, 5_000);
    expect(durations).toHaveLength(2);
    expect(durations.find((item) => item.participantId === firstId)!.durationMs).toBe(1_000);
    expect(durations.find((item) => item.participantId === added.participant.id)!.durationMs).toBe(3_000);
  });
});
