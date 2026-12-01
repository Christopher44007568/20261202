import { useState } from 'preact/hooks';
import { formatDuration, getVirtualMs } from '../core/clock';
import { computeTaskDurations } from '../core/recorder';
import type { SessionState } from '../core/types';
import type { NewEventInput } from '../core/recorder';

interface Props {
  session: SessionState;
  nowWall: number;
  onRecord: (input: NewEventInput) => void;
}

export function TaskControls({ session, nowWall, onRecord }: Props) {
  const [taskName, setTaskName] = useState('');
  const nowVirtual = getVirtualMs(session.clock, nowWall);
  const durations = computeTaskDurations(session, nowVirtual);
  const participantName = (id: string) =>
    session.participants.find((item) => item.id === id)?.name ?? '未知被试';

  const startTask = () => {
    const name = taskName.trim();
    if (!name) {
      return;
    }
    onRecord({ type: 'task-start', taskName: name });
  };

  const endOpenTask = (name: string) => {
    onRecord({ type: 'task-end', taskName: name });
  };

  return (
    <section class="panel">
      <h2>任务计时</h2>
      <div class="row">
        <input
          value={taskName}
          placeholder="任务名称，例如：完成首次下单"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              startTask();
            }
          }}
          onInput={(event) => setTaskName(event.currentTarget.value)}
        />
        <button type="button" class="btn" disabled={!taskName.trim()} onClick={startTask}>
          开始任务
        </button>
      </div>
      {durations.length > 0 && (
        <table class="duration-table">
          <thead>
            <tr>
              <th>任务</th>
              <th>被试</th>
              <th class="num">已用（暂停已剔除）</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {durations.map((item) => (
              <tr key={`${item.participantId}-${item.taskName}`}>
                <td>{item.taskName}</td>
                <td>{participantName(item.participantId)}</td>
                <td class="num">
                  {formatDuration(item.currentMs)}
                  {item.openSinceMs !== null && <span class="live-badge">进行中</span>}
                </td>
                <td>
                  {item.openSinceMs !== null && (
                    <button
                      type="button"
                      class="btn btn-small"
                      onClick={() => endOpenTask(item.taskName)}
                    >
                      结束
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
