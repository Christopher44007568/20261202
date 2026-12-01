export type StepStatus = 'pending' | 'running' | 'paused' | 'completed';

export type ExecutionEventKind =
  | 'started'
  | 'paused'
  | 'resumed'
  | 'completed'
  | 'deviation';

export interface StepDefinition {
  id: string;
  index: number;
  code: string;
  title: string;
  description: string;
  plannedMinutes: number;
  completionCriteria: string;
}

export interface ExecutionEvent {
  id: string;
  stepId: string;
  kind: ExecutionEventKind;
  at: string;
  actor: string;
  note?: string;
}

export interface StepExecution {
  status: StepStatus;
  events: ExecutionEvent[];
}

export interface NoteRecord {
  stepId: string;
  text: string;
  revision: number;
  updatedAt: string;
  updatedBy: string;
}

export interface NoteVersion {
  text: string;
  revision: number;
  updatedAt: string;
  updatedBy: string;
}

export interface NoteConflict {
  id: string;
  stepId: string;
  status: 'unresolved';
  detectedAt: string;
  detectedBy: string;
  baseRevision: number;
  draft: NoteVersion;
  saved: NoteVersion;
}

export interface ProtocolMeta {
  id: string;
  code: string;
  title: string;
  objective: string;
  owner: string;
  location: string;
  startedAt: string;
  plannedMinutes: number;
}

export interface SharedState {
  schemaVersion: 1;
  revision: number;
  updatedAt: string;
  protocol: ProtocolMeta;
  steps: Record<string, StepExecution>;
  notes: Record<string, NoteRecord>;
  conflicts: NoteConflict[];
}

export interface LocalDraft {
  stepId: string;
  text: string;
  baseRevision: number;
  baseText: string;
  updatedAt: string;
}

export type StepActionKind = 'start' | 'pause' | 'complete' | 'deviation';

export interface StepActionResult {
  ok: boolean;
  error?: string;
}

export interface SaveNoteResult {
  outcome: 'saved' | 'conflict' | 'unchanged';
  conflictId?: string;
  noteRevision?: number;
  message: string;
}

export type ConflictResolution = 'draft' | 'saved' | 'merge';

export interface ResolutionResult {
  ok: boolean;
  message: string;
}
