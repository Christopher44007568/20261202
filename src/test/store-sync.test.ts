import { beforeEach, describe, expect, it } from 'vitest';
import { WorkbenchStore } from '../lib/state/store.svelte';
import { InMemoryBus } from './support';
import { createMemoryStorage } from '../lib/state/storage';
import type { StateStorage } from '../lib/state/storage';

describe('多标签页本地事件同步', () => {
  let sharedStorage: StateStorage;

  beforeEach(() => {
    InMemoryBus.reset();
    sharedStorage = createMemoryStorage();
  });

  function openTab(user: string): WorkbenchStore {
    const store = new WorkbenchStore(new InMemoryBus(), sharedStorage);
    store.switchUser(user);
    return store;
  }

  it('一个标签页派发任务，另一个标签页通过本地事件即时看到', () => {
    const tabA = openTab('赵维修');
    const tabB = openTab('钱工');

    const task = tabA.dispatchTask({
      title: '消防烟感更换',
      device: '烟感 SD-22',
      location: '3 号展厅',
      priority: 'high',
      assignee: '赵维修'
    });

    expect(tabB.state.tasks[task.id]?.title).toBe('消防烟感更换');
    expect(tabB.state.appliedEventIds).toContain(tabA.state.appliedEventIds.at(-1));
    expect(sharedStorage.loadEventLog().length).toBeGreaterThan(0);
  });

  it('两个标签页关闭同一任务时形成冲突清单并保留双方最后说明', () => {
    const tabA = openTab('赵维修');
    const tabB = openTab('钱工');

    const task = tabA.dispatchTask({
      title: '扶梯急停按钮检查',
      device: '自动扶梯 ESC-01',
      location: '中庭',
      priority: 'normal',
      assignee: '赵维修'
    });

    tabA.startTask(task.id);

    tabA.closeTask(task.id, 'A 标签页：按钮功能正常，关闭');
    tabB.closeTask(task.id, 'B 标签页：发现线缆松动，需复检');

    for (const store of [tabA, tabB]) {
      const synced = store.state.tasks[task.id]!;
      expect(synced.status).toBe('conflicted');
      expect(synced.closeStatements.map((s) => s.note)).toEqual([
        'A 标签页：按钮功能正常，关闭',
        'B 标签页：发现线缆松动，需复检'
      ]);
      expect(store.state.conflicts).toHaveLength(1);
      expect(store.state.conflicts[0]!.resolved).toBe(false);
    }

    tabA.resolveConflict(tabA.state.conflicts[0]!.id, 'keep_both', '两份说明均存档，安排复检');

    expect(tabB.state.tasks[task.id]!.status).toBe('closed');
    expect(tabB.state.conflicts[0]!.resolved).toBe(true);
    expect(tabB.state.conflicts[0]!.finalNote).toBe('两份说明均存档，安排复检');
  });

  it('离线重开标签页后通过事件日志重放恢复状态', () => {
    const tabA = openTab('赵维修');
    const task = tabA.dispatchTask({
      title: '监控云台校准',
      device: '云台 PTZ-05',
      location: '安防机房',
      priority: 'low',
      assignee: '孙班'
    });
    tabA.addProgressNote(task.id, '已完成水平角度校准');

    InMemoryBus.reset();
    const reopened = new WorkbenchStore(new InMemoryBus(), sharedStorage);

    expect(reopened.state.tasks[task.id]?.title).toBe('监控云台校准');
    expect(reopened.state.records.some((r) => r.content.includes('水平角度校准'))).toBe(true);
  });

  it('交接单在标签页之间同步并自动快照未关闭任务', () => {
    const tabA = openTab('赵维修');
    const tabB = openTab('钱工');

    tabA.dispatchTask({
      title: '配电柜测温',
      device: '配电柜 DB-02',
      location: '地下机房',
      priority: 'high',
      assignee: '赵维修'
    });
    tabA.createHandover('钱工', '白班 → 夜班', '配电柜测温需在 20 点前完成');

    expect(tabB.state.handovers).toHaveLength(1);
    expect(tabB.state.handovers[0]!.openTaskIds.length).toBeGreaterThan(0);
  });

  it('事件日志重复重放保持幂等，不会产生重复冲突且双方说明完整保留', () => {
    const tabA = openTab('赵维修');
    const task = tabA.dispatchTask({
      title: '照明回路检修',
      device: '配电箱 LGT-09',
      location: '4 号展厅',
      priority: 'normal',
      assignee: '赵维修'
    });
    tabA.startTask(task.id);

    tabA.closeTask(task.id, 'A：回路正常');

    const tabB = openTab('钱工');
    tabB.closeTask(task.id, 'B：空开老化已更换');

    expect(tabA.state.conflicts).toHaveLength(1);
    expect(tabB.state.conflicts).toHaveLength(1);

    const eventLog = sharedStorage.loadEventLog();

    InMemoryBus.reset();
    const reopened = new WorkbenchStore(new InMemoryBus(), createMemoryStorage());
    for (const event of eventLog) {
      reopened.applyRemoteEvent(event);
    }
    for (const event of [...eventLog].reverse()) {
      reopened.applyRemoteEvent(event);
    }

    const restored = reopened.state.tasks[task.id]!;
    expect(restored.status).toBe('conflicted');
    expect(reopened.state.conflicts).toHaveLength(1);
    expect(restored.closeStatements.map((s) => s.note).sort()).toEqual(
      ['A：回路正常', 'B：空开老化已更换'].sort()
    );
  });
});
