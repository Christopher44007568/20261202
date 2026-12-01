import { useState } from 'preact/hooks';
import type { Participant, SessionState } from '../core/types';

interface Props {
  session: SessionState;
  onAdd: (name: string) => Participant | null;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
}

export function ParticipantPanel({ session, onAdd, onSelect, onRename }: Props) {
  const [name, setName] = useState('');

  const submit = () => {
    const participant = onAdd(name);
    if (participant) {
      onSelect(participant.id);
    }
    setName('');
  };

  return (
    <section class="panel">
      <h2>被试</h2>
      <ul class="participant-list">
        {session.participants.map((participant) => {
          const isActive = participant.id === session.activeParticipantId;
          return (
            <li key={participant.id} class={isActive ? 'active' : ''}>
              <button
                type="button"
                class="participant-chip"
                onClick={() => onSelect(participant.id)}
                title={isActive ? '当前被试' : '切换为当前被试'}
              >
                {participant.name}
                {isActive && <span class="chip-badge">记录中</span>}
              </button>
              <input
                class="inline-rename"
                value={participant.name}
                aria-label={`重命名 ${participant.name}`}
                onInput={(event) => onRename(participant.id, event.currentTarget.value)}
              />
            </li>
          );
        })}
      </ul>
      <div class="row">
        <input
          value={name}
          placeholder="新被试名称"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              submit();
            }
          }}
          onInput={(event) => setName(event.currentTarget.value)}
        />
        <button type="button" class="btn" onClick={submit}>
          添加并切换
        </button>
      </div>
    </section>
  );
}
