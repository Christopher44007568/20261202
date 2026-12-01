import { beforeEach, describe, expect, it } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import ConflictsView from '../lib/components/ConflictsView.svelte';
import { WorkbenchStore } from '../lib/state/store.svelte';
import { InMemoryBus } from './support';
import { createMemoryStorage } from '../lib/state/storage';

describe('ConflictsView 冲突清单', () => {
  beforeEach(() => {
    InMemoryBus.reset();
    document.body.innerHTML = '';
  });

  it('渲染双方最后说明，裁决后同步最终结果', () => {
    const storage = createMemoryStorage();
    const tabA = new WorkbenchStore(new InMemoryBus(), storage);
    tabA.switchUser('赵维修');
    const tabB = new WorkbenchStore(new InMemoryBus(), storage);
    tabB.switchUser('钱工');

    const task = tabA.dispatchTask({
      title: '门禁闸机保养',
      device: '闸机 GATE-06',
      location: '南入口',
      priority: 'high',
      assignee: '赵维修'
    });
    tabA.startTask(task.id);
    tabA.closeTask(task.id, 'A：保养完成，运行正常');
    tabB.closeTask(task.id, 'B：发现齿轮磨损，建议停机');

    const { getByText, getByLabelText } = render(ConflictsView, {
      props: { store: tabA }
    });

    expect(getByText('A：保养完成，运行正常')).toBeTruthy();
    expect(getByText('B：发现齿轮磨损，建议停机')).toBeTruthy();

    const noteInput = getByLabelText('最终说明') as HTMLTextAreaElement;
    fireEvent.input(noteInput, { target: { value: '采纳双方意见，先停机再复检' } });
    fireEvent.click(getByText('完成裁决并同步'));

    expect(tabA.state.conflicts[0]!.resolved).toBe(true);
    expect(tabB.state.tasks[task.id]!.status).toBe('closed');
    expect(tabB.state.conflicts[0]!.finalNote).toBe('采纳双方意见，先停机再复检');
  });
});
