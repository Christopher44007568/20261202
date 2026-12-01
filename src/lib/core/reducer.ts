import type {
  CloseConflict,
  CloseStatement,
  WorkbenchEvent,
  WorkbenchState
} from './types';
import { deepClone } from './clone';

export function createInitialState(): WorkbenchState {
  return {
    tasks: {},
    records: [],
    handovers: [],
    conflicts: [],
    appliedEventIds: [],
    seq: 0
  };
}

function buildConflictId(taskId: string, statements: CloseStatement[]): string {
  const tabs = [...new Set(statements.map((s) => s.tabId))].sort();
  const baseRev = Math.min(...statements.map((s) => s.baseRev));
  return `conflict-${taskId}-${baseRev}-${tabs.join('_')}`;
}

function upsertConflict(state: WorkbenchState, conflict: CloseConflict): void {
  const index = state.conflicts.findIndex((item) => item.id === conflict.id);
  if (index >= 0) {
    const existing = state.conflicts[index]!;
    const merged = new Map<string, CloseStatement>();
    for (const statement of [...existing.statements, ...conflict.statements]) {
      merged.set(statement.tabId, statement);
    }
    state.conflicts[index] = {
      ...existing,
      statements: [...merged.values()].sort((first, second) => first.at - second.at)
    };
  } else {
    state.conflicts.push(conflict);
  }
}

function applyTaskClosed(
  state: WorkbenchState,
  event: Extract<WorkbenchEvent, { type: 'task_closed' }>
): void {
  const task = state.tasks[event.taskId];
  if (!task) {
    return;
  }

  const incoming = event.statement;
  const alreadyHasStatement = task.closeStatements.some(
    (statement) => statement.tabId === incoming.tabId && statement.baseRev === incoming.baseRev
  );
  if (alreadyHasStatement) {
    return;
  }

  const otherStatements = task.closeStatements.filter(
    (statement) => statement.tabId !== incoming.tabId
  );

  if (task.status === 'closed' || task.status === 'conflicted') {
    if (otherStatements.length === 0) {
      task.closeStatements = [...task.closeStatements, incoming];
      return;
    }

    const statements = [...otherStatements, incoming].sort((a, b) => a.at - b.at);
    const conflictId = buildConflictId(task.id, statements);
    const existingConflict = state.conflicts.find((item) => item.id === conflictId);
    const conflict: CloseConflict = existingConflict ?? {
      id: conflictId,
      taskId: task.id,
      taskTitle: task.title,
      baseRev: Math.min(...statements.map((s) => s.baseRev)),
      statements: [],
      detectedAt: event.at,
      detectedBy: event.user,
      resolved: false
    };
    conflict.statements = statements;

    task.status = 'conflicted';
    task.closeStatements = statements;
    task.updatedAt = Math.max(task.updatedAt, event.at);
    upsertConflict(state, conflict);
    return;
  }

  task.status = 'closed';
  task.rev = task.rev + 1;
  task.updatedAt = event.at;
  task.closeStatements = [incoming];
}

export function reduceEvent(
  currentState: WorkbenchState,
  event: WorkbenchEvent
): WorkbenchState {
  if (currentState.appliedEventIds.includes(event.id)) {
    return currentState;
  }

  const state: WorkbenchState = {
    ...currentState,
    tasks: { ...currentState.tasks },
    records: [...currentState.records],
    handovers: [...currentState.handovers],
    conflicts: [...currentState.conflicts],
    appliedEventIds: [...currentState.appliedEventIds, event.id]
  };

  switch (event.type) {
    case 'task_created': {
      if (!state.tasks[event.task.id]) {
        state.tasks[event.task.id] = deepClone(event.task);
      }
      break;
    }
    case 'task_updated': {
      const task = state.tasks[event.taskId];
      if (task && event.rev > task.rev) {
        state.tasks[event.taskId] = {
          ...task,
          ...event.patch,
          id: task.id,
          rev: event.rev,
          updatedAt: event.at
        };
      }
      break;
    }
    case 'task_closed': {
      const closedTask = state.tasks[event.taskId];
      if (closedTask) {
        state.tasks[event.taskId] = deepClone(closedTask);
        applyTaskClosed(state, event);
      }
      break;
    }
    case 'record_added': {
      if (!state.records.some((record) => record.id === event.record.id)) {
      state.records.push(deepClone(event.record));
      }
      break;
    }
    case 'handover_created': {
      if (!state.handovers.some((item) => item.id === event.handover.id)) {
        state.handovers.push(deepClone(event.handover));
      }
      break;
    }
    case 'conflict_detected': {
      const task = state.tasks[event.conflict.taskId];
      if (task) {
        const clonedTask = deepClone(task);
        clonedTask.status = 'conflicted';
        const knownTabs = new Set(clonedTask.closeStatements.map((s) => s.tabId));
        for (const statement of event.conflict.statements) {
          if (!knownTabs.has(statement.tabId)) {
            clonedTask.closeStatements.push(deepClone(statement));
          }
        }
        state.tasks[task.id] = clonedTask;
      }
      upsertConflict(state, deepClone(event.conflict));
      break;
    }
    case 'conflict_resolved': {
      const index = state.conflicts.findIndex((item) => item.id === event.conflictId);
      if (index >= 0) {
        const conflict = state.conflicts[index]!;
        state.conflicts[index] = {
          ...conflict,
          resolved: true,
          resolution: event.resolution,
          resolvedBy: event.user,
          resolvedAt: event.at,
          finalNote: event.finalNote
        };
        const task = state.tasks[conflict.taskId];
        if (task) {
          state.tasks[conflict.taskId] = {
            ...task,
            status: 'closed',
            updatedAt: event.at
          };
        }
      }
      break;
    }
  }

  return state;
}

export function reduceEvents(
  state: WorkbenchState,
  events: WorkbenchEvent[]
): WorkbenchState {
  return events.reduce(reduceEvent, state);
}
