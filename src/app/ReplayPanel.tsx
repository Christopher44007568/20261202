import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { formatClock } from '../core/clock';
import { ReplayPlayer, type ReplaySnapshot } from '../core/replay';
import type { EventType, SessionEvent, SessionState } from '../core/types';

const TYPE_LABELS: Record<EventType, string> = {
  'task-start': '任务开始',
  'task-end': '任务结束',
  observation: '观察',
  failure: '失败点',
  note: '笔记',
};

const SPEEDS = [0.5, 1, 2, 4];

interface Props {
  session: SessionState;
  onCursorChange?: (cursorSeq: number | null) => void;
  seekRequest?: { seq: number; nonce: number } | null;
}

export function ReplayPanel({ session, onCursorChange, seekRequest }: Props) {
  const [snapshot, setSnapshot] = useState<ReplaySnapshot | null>(null);
  const playerRef = useRef<ReplayPlayer | null>(null);
  const cursorCallbackRef = useRef(onCursorChange);
  cursorCallbackRef.current = onCursorChange;

  const events = useMemo(
    () => [...session.events].sort((a, b) => a.seq - b.seq),
    [session.events],
  );
  const eventSignature = events.map((event) => event.id).join('|');

  useEffect(() => {
    const player = new ReplayPlayer(events, (next) => {
      setSnapshot(next);
      cursorCallbackRef.current?.(
        next.cursorIndex >= 0 ? events[next.cursorIndex]?.seq ?? null : null,
      );
    });
    playerRef.current = player;
    setSnapshot(player.getSnapshot());
    return () => player.destroy();
    // Re-create only when the event set changes, not on every events array identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventSignature]);

  useEffect(() => {
    playerRef.current?.setEvents(events);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventSignature]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current) {
      return;
    }
    playerRef.current.seekToSeq(seekRequest.seq);
  }, [seekRequest, events]);

  const participantName = (id: string) =>
    session.participants.find((item) => item.id === id)?.name ?? '已删除被试';

  const renderRow = (event: SessionEvent, upcoming: boolean) => (
    <li key={event.id} class={`replay-row ${upcoming ? 'upcoming' : ''}`}>
      <span class="event-clock">{formatClock(event.clockMs)}</span>
      <span class={`event-tag tag-${event.type}`}>{TYPE_LABELS[event.type]}</span>
      <span class="event-participant">{participantName(event.participantId)}</span>
      <span class="event-text">
        {event.taskName ? `「${event.taskName}」` : ''}
        {event.text ?? ''}
      </span>
    </li>
  );

  if (events.length === 0) {
    return (
      <section class="panel replay-panel">
        <h2>本地回放</h2>
        <p class="hint">记录至少一个事件后即可回放事件顺序。</p>
      </section>
    );
  }

  const player = playerRef.current;
  const position = snapshot?.positionMs ?? 0;
  const duration = player?.durationMs ?? 0;

  return (
    <section class="panel replay-panel">
      <h2>本地回放</h2>
      <div class="replay-head">
        <span class="replay-position">{formatClock(position)}</span>
        <span class="replay-duration">/ {formatClock(duration)}</span>
        <span class="replay-phase">{phaseLabel(snapshot?.phase)}</span>
      </div>

      <input
        class="seek-range"
        type="range"
        min={0}
        max={Math.max(1, duration)}
        step={100}
        value={Math.min(position, duration)}
        aria-label="回放进度"
        onChange={(event) => player?.seekToTime(Number(event.currentTarget.value))}
      />

      <div class="row replay-controls">
        <button type="button" class="btn" onClick={() => player?.reset()}>
          ⏮ 重置
        </button>
        <button type="button" class="btn" onClick={() => player?.stepBackward()}>
          ◂ 上一事件
        </button>
        {snapshot?.phase === 'playing' ? (
          <button type="button" class="btn btn-warn" onClick={() => player?.pause()}>
            ⏸ 暂停回放
          </button>
        ) : (
          <button type="button" class="btn btn-primary" onClick={() => player?.play()}>
            ▸ 播放
          </button>
        )}
        <button type="button" class="btn" onClick={() => player?.stepForward()}>
          下一事件 ▸
        </button>
        <label class="speed-select">
          速度
          <select
            value={player?.currentSpeed ?? 1}
            onChange={(event) => player?.setSpeed(Number(event.currentTarget.value))}
          >
            {SPEEDS.map((speed) => (
              <option key={speed} value={speed}>
                {speed}×
              </option>
            ))}
          </select>
        </label>
      </div>

      <p class="hint replay-invariant">
        定位仅移动回放游标；回到上方继续记录只会追加事件，已播放与未播放事件都不会被销毁。
      </p>

      <ul class="event-log replay-log">
        {snapshot?.visibleEvents.map((event) => renderRow(event, false))}
        {snapshot?.upcomingEvents.map((event) => renderRow(event, true))}
      </ul>
    </section>
  );
}

function phaseLabel(phase: ReplaySnapshot['phase'] | undefined): string {
  switch (phase) {
    case 'playing':
      return '播放中';
    case 'paused':
      return '已暂停';
    case 'finished':
      return '播放结束';
    default:
      return '待播放';
  }
}
