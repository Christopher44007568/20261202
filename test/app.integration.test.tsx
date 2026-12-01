/** @jsxImportSource preact */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { App } from '../src/app/App';
import { STORAGE_KEY } from '../src/core/storage';

async function flush(): Promise<void> {
  await act(() => Promise.resolve());
}

function typeInto(textarea: HTMLTextAreaElement, value: string): void {
  textarea.value = value;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('app integration', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="app"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('records events across pause/resume and preserves events after replay seek', async () => {
    const root = document.getElementById('app')!;
    render(<App />, root);

    await act(() => {
      root.querySelector<HTMLButtonElement>('button.btn')!.click();
    });
    expect(root.querySelector('.clock-badge')?.textContent).toBe('已暂停');

    await act(() => {
      Array.from(root.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('恢复 / 开始'))!
        .click();
    });
    expect(root.querySelector('.clock-badge')?.textContent).toBe('记录中');

    const textarea = root.querySelector('textarea')!;
    await act(() => {
      typeInto(textarea, '用户在导航栏停留较久');
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('.record-event-btn')!.click();
    });
    expect(root.querySelectorAll('.event-row')).toHaveLength(1);

    await act(() => {
      Array.from(root.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('暂停'))!
        .click();
    });
    expect(root.querySelector('.clock-badge')?.textContent).toBe('已暂停');

    await act(() => {
      typeInto(textarea, '暂停期间补一条笔记');
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('.record-event-btn')!.click();
    });

    // Replay seeks to the first event; upcoming count is one.
    await act(() => {
      const rows = root.querySelectorAll('.event-row .icon-btn');
      (rows[rows.length - 1] as HTMLButtonElement).click();
    });
    await flush();
    const upcoming = root.querySelectorAll('.replay-log li.upcoming');
    expect(upcoming).toHaveLength(1);

    // Continue recording after seeking: no prior event is destroyed.
    await act(() => {
      typeInto(textarea, '定位后继续记录的新事件');
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('.record-event-btn')!.click();
    });
    expect(root.querySelectorAll('.event-row')).toHaveLength(3);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.version).toBe(1);
    expect(stored.sessions[0].events).toHaveLength(3);
  });
});
