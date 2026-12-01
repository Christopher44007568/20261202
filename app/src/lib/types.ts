export type NoteField = 'content' | 'tags' | 'needsVerify' | 'verifyComment';

export const NOTE_FIELDS: NoteField[] = ['content', 'tags', 'needsVerify', 'verifyComment'];

export interface FieldMeta {
  updatedAt: number;
  updatedBy: string;
}

export interface NoteSnapshot {
  content: string;
  tags: string[];
  needsVerify: boolean;
  verifyComment: string;
}

export interface RevisionChange {
  field: NoteField;
  from: unknown;
  to: unknown;
}

export interface Revision {
  id: string;
  at: number;
  by: string;
  version: number;
  changes: RevisionChange[];
  snapshot: NoteSnapshot;
}

export interface Note extends NoteSnapshot {
  id: string;
  interviewId: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  fieldMeta: Record<NoteField, FieldMeta>;
  revisions: Revision[];
}

export interface Interviewee {
  name: string;
  role: string;
  organization: string;
}

export interface Interview {
  id: string;
  title: string;
  interviewee: Interviewee;
  date: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  mergedFrom: string[];
}

export interface WorkspaceData {
  interviews: Interview[];
  notes: Note[];
  allTags: string[];
  savedAt: number;
}

export interface NoteDraft extends NoteSnapshot {
  noteId: string;
  base: NoteSnapshot;
  baseVersion: number;
  baseFieldMeta: Record<NoteField, FieldMeta>;
  updatedAt: number;
  dirty: boolean;
}

export interface FieldConflict {
  id: string;
  noteId: string;
  field: NoteField;
  localValue: unknown;
  remoteValue: unknown;
  localBy: string;
  remoteBy: string;
  at: number;
}

export interface Filters {
  query: string;
  tags: string[];
  onlyNeedsVerify: boolean;
}

export interface CursorPos {
  start: number;
  end: number;
}

export interface TabUiState {
  filters: Filters;
  selectedInterviewId: string | null;
  cursors: Record<string, CursorPos>;
  scroll: { list: number; editor: number };
  focusedNoteId: string | null;
}

export interface DraftMirror {
  tabId: string;
  tabLabel: string;
  heartbeat: number;
  drafts: Record<string, NoteDraft>;
}
