import type {
  ConflictResolution,
  MaintenanceRecord,
  MaintenanceTask,
  Priority,
  RecordType,
  ShiftHandover,
  WorkbenchEvent,
  WorkbenchState
} from '../core/types';
import { createId, createTabId } from '../core/ids';
import { createInitialState, reduceEvent, reduceEvents } from '../core/reducer';
import { buildSeedEvents } from '../core/seed';
import { createEventBus, type EventBus } from './bus';
import { createLocalStorageStorage, type StateStorage } from './storage';

const CURRENT_USER_KEY = 'hall-maintenance.current-user';

export const USER_DIRECTORY = ['赵维修', '钱工', '孙班', '李主管'] as const;

export interface DispatchInput {
  title: string;
  device: string;
  location: string;
  priority: Priority;
  assignee: string;
}

export class WorkbenchStore {
  tabId = createTabId();
  currentUser = $state('赵维修');
  state = $state<WorkbenchState>(createInitialState());
  lastEventAt = $state<number | null>(null);

  private bus: EventBus;
  private storage: StateStorage;

  constructor(bus?: EventBus, storage?: StateStorage) {
    this.bus = bus ?? createEventBus(this.tabId);
    this.storage = storage ?? createLocalStorageStorage();

    if (typeof sessionStorage !== 'undefined') {
      const savedUser = sessionStorage.getItem(CURRENT_USER_KEY);
      if (savedUser) {
        this.currentUser = savedUser;
      }
    }

    this.bootstrap();
    this.bus.subscribe((event) => this.handleRemote(event));
  }

  private bootstrap(): void {
    const persisted = this.storage.loadState();
    const eventLog = this.storage.loadEventLog();

    if (persisted && eventLog.length > 0) {
      this.state = reduceEvents(createInitialState(), eventLog);
    } else if (persisted) {
      this.state = persisted;
    } else {
      const seedEvents = buildSeedEvents(this.tabId, this.currentUser);
      this.state = reduceEvents(createInitialState(), seedEvents);
      for (const event of seedEvents) {
        this.storage.appendEvent(event);
      }
      this.storage.saveState(this.state);
    }
    this.lastEventAt = eventLog.at(-1)?.at ?? null;
  }

  private emit(event: WorkbenchEvent): void {
    this.state = reduceEvent(this.state, event);
    this.storage.appendEvent(event);
    this.storage.saveState(this.state);
    this.lastEventAt = event.at;
    this.bus.post(event);
  }

  private handleRemote(event: WorkbenchEvent): void {
    if (this.state.appliedEventIds.includes(event.id)) {
      return;
    }
    this.state = reduceEvent(this.state, event);
    this.storage.appendEvent(event);
    this.storage.saveState(this.state);
    this.lastEventAt = event.at;
  }

  applyRemoteEvent(event: WorkbenchEvent): void {
    this.handleRemote(event);
  }

  private baseEvent(
    type: WorkbenchEvent['type'],
    at: number
  ): Pick<WorkbenchEvent, 'id' | 'seq' | 'origin' | 'at' | 'user' | 'tabId' | 'type'> {
    return {
      id: createId('evt'),
      seq: this.state.appliedEventIds.length + 1,
      origin: this.tabId,
      at,
      user: this.currentUser,
      tabId: this.tabId,
      type
    };
  }

  switchUser(user: string): void {
    this.currentUser = user;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(CURRENT_USER_KEY, user);
    }
  }

  dispatchTask(input: DispatchInput): MaintenanceTask {
    const now = Date.now();
    const task: MaintenanceTask = {
      id: createId('task'),
      title: input.title,
      device: input.device,
      location: input.location,
      priority: input.priority,
      status: 'pending',
      assignee: input.assignee || '未指派',
      createdAt: now,
      updatedAt: now,
      rev: 0,
      closeStatements: []
    };

    this.emit({
      ...this.baseEvent('task_created', now),
      type: 'task_created',
      task
    });
    this.addRecord(task.id, task.title, 'dispatch', `派发任务，负责人：${task.assignee}`);
    return task;
  }

  startTask(taskId: string): void {
    const task = this.state.tasks[taskId];
    if (!task || task.status !== 'pending') {
      return;
    }
    const now = Date.now();
    this.emit({
      ...this.baseEvent('task_updated', now),
      type: 'task_updated',
      taskId,
      patch: { status: 'in_progress', assignee: this.currentUser },
      rev: task.rev + 1
    });
    this.addRecord(taskId, task.title, 'progress', '开始维护，任务进入进行中');
  }

  addProgressNote(taskId: string, content: string): void {
    const task = this.state.tasks[taskId];
    if (!task || !content.trim()) {
      return;
    }
    this.addRecord(taskId, task.title, 'progress', content.trim());
  }

  closeTask(taskId: string, note: string): void {
    const task = this.state.tasks[taskId];
    const trimmed = note.trim();
    if (!task || !trimmed) {
      return;
    }
    const now = Date.now();
    this.emit({
      ...this.baseEvent('task_closed', now),
      type: 'task_closed',
      taskId,
      statement: {
        tabId: this.tabId,
        user: this.currentUser,
        note: trimmed,
        at: now,
        baseRev: task.rev
      }
    });
    this.addRecord(taskId, task.title, 'close', `关闭说明：${trimmed}`);
  }

  private addRecord(
    taskId: string,
    taskTitle: string,
    type: RecordType,
    content: string
  ): void {
    const now = Date.now();
    const record: MaintenanceRecord = {
      id: createId('rec'),
      taskId,
      taskTitle,
      type,
      user: this.currentUser,
      tabId: this.tabId,
      content,
      at: now
    };
    this.emit({
      ...this.baseEvent('record_added', now),
      type: 'record_added',
      record
    });
  }

  createHandover(toUser: string, shift: string, summary: string): ShiftHandover | null {
    const trimmed = summary.trim();
    if (!toUser || !trimmed) {
      return null;
    }
    const now = Date.now();
    const openTaskIds = Object.values(this.state.tasks)
      .filter((task) => task.status !== 'closed')
      .map((task) => task.id);
    const conflictIds = this.state.conflicts
      .filter((conflict) => !conflict.resolved)
      .map((conflict) => conflict.id);

    const handover: ShiftHandover = {
      id: createId('hand'),
      fromUser: this.currentUser,
      toUser,
      shift: shift || '常规班次',
      summary: trimmed,
      openTaskIds,
      conflictIds,
      user: this.currentUser,
      tabId: this.tabId,
      at: now
    };

    this.emit({
      ...this.baseEvent('handover_created', now),
      type: 'handover_created',
      handover
    });
    return handover;
  }

  resolveConflict(conflictId: string, resolution: ConflictResolution, finalNote: string): void {
    const conflict = this.state.conflicts.find((item) => item.id === conflictId);
    const trimmed = finalNote.trim();
    if (!conflict || conflict.resolved || !trimmed) {
      return;
    }
    const now = Date.now();
    this.emit({
      ...this.baseEvent('conflict_resolved', now),
      type: 'conflict_resolved',
      conflictId,
      resolution,
      finalNote: trimmed
    });
  }

  destroy(): void {
    this.bus.destroy();
  }
}

let singleton: WorkbenchStore | null = null;

export function getWorkbench(): WorkbenchStore {
  if (!singleton) {
    singleton = new WorkbenchStore();
  }
  return singleton;
}
