import type { MaintenanceTask, WorkbenchEvent, WorkbenchState } from './types';
import { createId } from './ids';
import { createInitialState, reduceEvents } from './reducer';

function makeTask(partial: Partial<MaintenanceTask> & Pick<MaintenanceTask, 'title' | 'device' | 'location'>): MaintenanceTask {
  const now = Date.now();
  return {
    id: createId('task'),
    priority: 'normal',
    status: 'pending',
    assignee: '未指派',
    createdAt: now,
    updatedAt: now,
    rev: 0,
    closeStatements: [],
    ...partial
  };
}

export function buildSeedEvents(tabId: string, user: string): WorkbenchEvent[] {
  const now = Date.now();
  const tasks = [
    makeTask({
      title: '中央空调出风口异响排查',
      device: '空调机组 AHU-01',
      location: '1 号展厅东侧',
      priority: 'high',
      assignee: '赵维修'
    }),
    makeTask({
      title: 'LED 大屏灯珠巡检',
      device: 'LED 拼接屏 B-12',
      location: '主展区中央',
      priority: 'normal',
      assignee: '钱工'
    }),
    makeTask({
      title: '安检门灵敏度校准',
      device: '安检门 SEC-03',
      location: '北入口',
      priority: 'low',
      assignee: '孙班'
    })
  ];

  return tasks.map((task, index) => ({
    type: 'task_created',
    id: createId('evt'),
    seq: index + 1,
    origin: 'seed',
    at: now + index,
    user,
    tabId,
    task
  }));
}

export function buildSeedState(tabId: string, user: string): WorkbenchState {
  return reduceEvents(createInitialState(), buildSeedEvents(tabId, user));
}
