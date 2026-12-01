import { useState } from 'preact/hooks';
import { formatClock, getVirtualMs, isRunning } from '../core/clock';
import type { NewEventInput } from '../core/recorder';
import type { Participant, SessionEvent, SessionState } from '../core/types';
import { useNow } from '../hooks/useNow';
import { EventComposer } from './EventComposer';
import { EventLog } from './EventLog';
import { ParticipantPanel } from './ParticipantPanel';
import { TaskControls } from './TaskControls';

interface Props {
  session: SessionState;
  onPause: () => void;
  onResume: () => void;
  onRecord: (input: NewEventInput) => void;
  onAddSubject: (name: string) => Participant | null;
  onSelectSubject: (id: string) => void;
  onRenameSubject: (id: string, name: string) => void;
  onRenameSession: (title: string) => void;
  replayCursorSeq: number | null;
  onSeekFromLog?: (event: SessionEvent) => void;
}

export function RecorderView({
  session,
  onPause,
  onResume,
  onRecord,
  onAddSubject,
  onSelectSubject,
  onRenameSubject,
  onRenameSession,
  replayCursorSeq,
  onSeekFromLog,
}: Props) {
  const now = useNow(200);
  const [titleDraft, setTitleDraft] = useState(session.title);
  const running = isRunning(session.clock);
  const virtualMs = getVirtualMs(session.clock, now);
  const activeParticipant = session.participants.find(
    (item) => item.id === session.activeParticipantId,
  );

  return (
    <div class="recorder">
      <section class="panel clock-panel">
        <div class="clock-head">
          <input
            class="title-input"
            value={titleDraft}
            aria-label="会话标题"
            onInput={(event) => setTitleDraft(event.currentTarget.value)}
            onBlur={() => onRenameSession(titleDraft)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
            }}
          />
          <div class={`clock-badge ${session.clock.status}`}>
            {running ? '记录中' : '已暂停'}
          </div>
        </div>
        <div class="clock-readout" aria-live="polite">
          {formatClock(virtualMs)}
        </div>
        <p class="clock-hint">
          虚拟会话时间{running ? '随真实时间流动' : '已冻结，暂停期间不计入任何任务耗时'} ·
          当前被试：{activeParticipant?.name ?? '无'}
        </p>
        <div class="row">
          {running ? (
            <button type="button" class="btn btn-warn" onClick={onPause}>
              暂停
            </button>
          ) : (
            <button type="button" class="btn btn-primary" onClick={onResume}>
              恢复 / 开始
            </button>
          )}
        </div>
      </section>

      <ParticipantPanel
        session={session}
        onAdd={onAddSubject}
        onSelect={onSelectSubject}
        onRename={onRenameSubject}
      />

      <TaskControls session={session} nowWall={now} onRecord={onRecord} />

      <EventComposer running={running} onRecord={onRecord} />

      <EventLog
        session={session}
        replayCursorSeq={replayCursorSeq}
        onSeek={onSeekFromLog}
      />
    </div>
  );
}
