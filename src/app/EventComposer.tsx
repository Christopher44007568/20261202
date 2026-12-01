import { useState } from 'preact/hooks';
import type { EventType } from '../core/types';
import type { NewEventInput } from '../core/recorder';

interface Props {
  running: boolean;
  onRecord: (input: NewEventInput) => void;
}

const QUICK_TYPES: { type: EventType; label: string; hint: string }[] = [
  { type: 'observation', label: '观察', hint: '记录一个观察点' },
  { type: 'failure', label: '失败点', hint: '记录一个失败/困惑点' },
  { type: 'note', label: '笔记', hint: '记录任意备注' },
];

export function EventComposer({ running, onRecord }: Props) {
  const [type, setType] = useState<EventType>('observation');
  const [text, setText] = useState('');

  const submit = (eventType: EventType, content: string) => {
    if (!content.trim()) {
      return;
    }
    onRecord({ type: eventType, text });
    setText('');
  };

  return (
    <section class="panel">
      <h2>记录事件</h2>
      <div class="type-switch" role="group" aria-label="事件类型">
        {QUICK_TYPES.map((item) => (
          <button
            key={item.type}
            type="button"
            class={`chip ${type === item.type ? 'chip-on' : ''} chip-${item.type}`}
            title={item.hint}
            onClick={() => setType(item.type)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div class="row">
        <textarea
          rows={2}
          value={text}
          placeholder={`输入${QUICK_TYPES.find((item) => item.type === type)?.label ?? ''}内容，Ctrl/⌘ + Enter 快速记录`}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              submit(type, text);
            }
          }}
          onInput={(event) => setText(event.currentTarget.value)}
        />
      </div>
      <div class="row">
        <button
          type="button"
          class="btn btn-primary record-event-btn"
          disabled={!text.trim()}
          onClick={() => submit(type, text)}
        >
          记录{running ? '' : '（暂停中，时间戳冻结）'}
        </button>
      </div>
    </section>
  );
}
