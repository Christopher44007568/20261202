import type { SessionState } from '../core/types';
import { formatClock } from '../core/clock';
import { getVirtualMs } from '../core/clock';
import { useNow } from '../hooks/useNow';

interface Props {
  sessions: SessionState[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}

export function SessionList({ sessions, activeId, onSelect, onRemove }: Props) {
  const now = useNow(1_000);
  return (
    <aside class="session-list">
      <h2>会话</h2>
      {sessions.length === 0 && <p class="hint">暂无会话</p>}
      <ul>
        {sessions.map((session) => (
          <li key={session.id}>
            <button
              type="button"
              class={`session-item ${session.id === activeId ? 'active' : ''}`}
              onClick={() => onSelect(session.id)}
            >
              <span class="session-title">{session.title}</span>
              <span class="session-meta">
                {session.events.length} 个事件 · {formatClock(getVirtualMs(session.clock, now))}
              </span>
              <span class={`status-dot ${session.clock.status}`} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title="删除会话"
              onClick={() => {
                if (window.confirm(`确定删除会话「${session.title}」？`)) {
                  onRemove(session.id);
                }
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
