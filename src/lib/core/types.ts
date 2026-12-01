export type TaskStatus = 'pending' | 'in_progress' | 'closed' | 'conflicted';

export type Priority = 'low' | 'normal' | 'high';

export type RecordType = 'dispatch' | 'progress' | 'close' | 'handover';

export interface CloseStatement {
  tabId: string;
  user: string;
  note: string;
  at: number;
  baseRev: number;
}

export interface MaintenanceTask {
  id: string;
  title: string;
  device: string;
  location: string;
  priority: Priority;
  status: TaskStatus;
  assignee: string;
  createdAt: number;
  updatedAt: number;
  rev: number;
  closeStatements: CloseStatement[];
}

export interface MaintenanceRecord {
  id: string;
  taskId: string;
  taskTitle: string;
  type: RecordType;
  user: string;
  tabId: string;
  content: string;
  at: number;
}

export interface ShiftHandover {
  id: string;
  fromUser: string;
  toUser: string;
  shift: string;
  summary: string;
  openTaskIds: string[];
  conflictIds: string[];
  user: string;
  tabId: string;
  at: number;
}

export type ConflictResolution = 'a' | 'b' | 'keep_both';

export interface CloseConflict {
  id: string;
  taskId: string;
  taskTitle: string;
  baseRev: number;
  statements: CloseStatement[];
  detectedAt: number;
  detectedBy: string;
  resolved: boolean;
  resolution?: ConflictResolution;
  resolvedBy?: string;
  resolvedAt?: number;
  finalNote?: string;
}

export type WorkbenchEvent =
  | {
      type: 'task_created';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      task: MaintenanceTask;
    }
  | {
      type: 'task_updated';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      taskId: string;
      patch: Partial<MaintenanceTask>;
      rev: number;
    }
  | {
      type: 'task_closed';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      taskId: string;
      statement: CloseStatement;
    }
  | {
      type: 'record_added';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      record: MaintenanceRecord;
    }
  | {
      type: 'handover_created';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      handover: ShiftHandover;
    }
  | {
      type: 'conflict_detected';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      conflict: CloseConflict;
    }
  | {
      type: 'conflict_resolved';
      id: string;
      seq: number;
      origin: string;
      at: number;
      user: string;
      tabId: string;
      conflictId: string;
      resolution: ConflictResolution;
      finalNote: string;
    };

export interface WorkbenchState {
  tasks: Record<string, MaintenanceTask>;
  records: MaintenanceRecord[];
  handovers: ShiftHandover[];
  conflicts: CloseConflict[];
  appliedEventIds: string[];
  seq: number;
}
