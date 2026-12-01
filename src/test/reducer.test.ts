import { describe, expect, it } from 'vitest';
import { createInitialState, reduceEvents } from '../lib/core/reducer';
import type { MaintenanceTask, WorkbenchEvent, WorkbenchState } from '../lib/core/types';

function makeTask(id: string, rev = 0): MaintenanceTask {
  return {
    id,
    title: `任务 ${id}`,
    device: '设备 X',
    location: '1 号厅',
    priority: 'normal',
    status: 'pending',
    assignee: '赵维修',
    createdAt: 1000,
    updatedAt: 1000,
    rev,
    closeStatements: []
  };
}

function event(partial: Partial<WorkbenchEvent> & Pick<WorkbenchEvent, 'type' | 'id'>): WorkbenchEvent {
  const base = {
    seq: 1,
    origin: 'tab-a',
    at: 2000,
    user: '赵维修',
    tabId: 'tab-a'
  };
  return { ...base, ...partial } as WorkbenchEvent;
}

describe('reduceEvent 冲突检测', () => {
  it('两个标签页基于同一 rev 关闭同一任务时生成冲突并保留双方说明', () => {
    const task = makeTask('task-1', 1);
    const initial: WorkbenchState = {
      ...createInitialState(),
      tasks: { 'task-1': task }
    };

    const state = reduceEvents(initial, [
      event({
        type: 'task_closed',
        id: 'evt-1',
        tabId: 'tab-a',
        taskId: 'task-1',
        statement: {
          tabId: 'tab-a',
          user: '赵维修',
          note: 'A 侧最后说明：已修复',
          at: 2000,
          baseRev: 1
        }
      }),
      event({
        type: 'task_closed',
        id: 'evt-2',
        seq: 2,
        origin: 'tab-b',
        tabId: 'tab-b',
        user: '钱工',
        taskId: 'task-1',
        statement: {
          tabId: 'tab-b',
          user: '钱工',
          note: 'B 侧最后说明：更换备件',
          at: 2001,
          baseRev: 1
        }
      })
    ]);

    expect(state.tasks['task-1']!.status).toBe('conflicted');
    expect(state.tasks['task-1']!.closeStatements).toHaveLength(2);
    expect(state.conflicts).toHaveLength(1);
    expect(state.conflicts[0]!.statements.map((s) => s.note)).toEqual([
      'A 侧最后说明：已修复',
      'B 侧最后说明：更换备件'
    ]);
  });

  it('重复投递同一事件时保持幂等', () => {
    const initial: WorkbenchState = {
      ...createInitialState(),
      tasks: { 'task-1': makeTask('task-1') }
    };
    const closeEvent = event({
      type: 'task_closed',
      id: 'evt-dup',
      taskId: 'task-1',
      statement: {
        tabId: 'tab-a',
        user: '赵维修',
        note: '关闭',
        at: 2000,
        baseRev: 0
      }
    });

    const once = reduceEvents(initial, [closeEvent]);
    const twice = reduceEvents(once, [closeEvent]);

    expect(twice.appliedEventIds).toEqual(['evt-dup']);
    expect(twice.tasks['task-1']!.closeStatements).toHaveLength(1);
    expect(twice).toEqual(once);
  });

  it('裁决冲突后任务回到已关闭并记录最终说明', () => {
    const initial: WorkbenchState = {
      ...createInitialState(),
      tasks: { 'task-1': makeTask('task-1', 1) }
    };
    const state = reduceEvents(initial, [
      event({
        type: 'task_closed',
        id: 'evt-1',
        taskId: 'task-1',
        statement: { tabId: 'tab-a', user: '赵维修', note: '说明 A', at: 2000, baseRev: 1 }
      }),
      event({
        type: 'task_closed',
        id: 'evt-2',
        seq: 2,
        origin: 'tab-b',
        tabId: 'tab-b',
        user: '钱工',
        taskId: 'task-1',
        statement: { tabId: 'tab-b', user: '钱工', note: '说明 B', at: 2001, baseRev: 1 }
      })
    ]);

    const conflictId = state.conflicts[0]!.id;
    const resolved = reduceEvents(state, [
      event({
        type: 'conflict_resolved',
        id: 'evt-3',
        seq: 3,
        conflictId,
        resolution: 'keep_both',
        finalNote: '两份说明均有效'
      })
    ]);

    expect(resolved.tasks['task-1']!.status).toBe('closed');
    expect(resolved.conflicts[0]!.resolved).toBe(true);
    expect(resolved.conflicts[0]!.finalNote).toBe('两份说明均有效');
  });
});
