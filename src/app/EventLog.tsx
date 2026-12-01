import { formatClock } from '../core/clock';
import type { EventType, SessionEvent, SessionState } from '../core/types';

const TYPE_LABELS: Record<EventType, string> = {
  'task-start': '任务开始',
  'task-end': '任务结束',
  observation: '观察',
  failure: '失败点',
  note: '笔记',
};

interface Props {
  session: SessionState;
  /** seq of the last event at the replay head; null when replay is closed. */
  replayCursorSeq: number | null;
  onSeek?: (event: SessionEvent) => void;
}

export function EventLog({ session, replayCursorSeq, onSeek }: Props) {
  const nameOf = (id: string) =>
    session.participants.find((item) => item.id === id)?.name ?? '已删除被试';
  const events = [...session.events].sort((a, b) => b.seq - a.seq);

  return (
    <section class="panel">
      <h2>事件时间线（{session.events.length}）</h2>
      {events.length === 0 && <p class="hint">还没有事件。先恢复计时，再记录第一条。</p>}
      <ul class="event-log">
        {events.map((event) => {
          const beforeHead =
            replayCursorSeq === null || event.seq <= replayCursorSeq;
          return (
            <li
              key={event.id}
              class={`event-row event-${event.type} ${beforeHead ? '' : 'upcoming'}`}
            >
              <span class="event-clock">{formatClock(event.clockMs)}</span>
              <span class={`event-tag tag-${event.type}`}>{TYPE_LABELS[event.type]}</span>
              <span class="event-participant">{nameOf(event.participantId)}</span>
              <span class="event-text">
                {event.taskName ? `「${event.taskName}」` : ''}
                {event.text ?? ''}
              </span>
              {onSeek && (
                <button
                  type="button"
                  class="icon-btn"
                  title="在回放中定位到此事件"
                  onClick={() => onSeek(event)}
                >
                  ⤺
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
