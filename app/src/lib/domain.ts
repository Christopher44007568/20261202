import type {
  FieldConflict,
  FieldMeta,
  Interview,
  Note,
  NoteDraft,
  NoteField,
  NoteSnapshot,
  Revision,
  RevisionChange,
  WorkspaceData
} from './types';
import { NOTE_FIELDS } from './types';
import { newId } from './storage';

export function snapshotOf(note: NoteSnapshot): NoteSnapshot {
  return {
    content: note.content,
    tags: [...note.tags],
    needsVerify: note.needsVerify,
    verifyComment: note.verifyComment
  };
}

export function createNote(interviewId: string, tabId: string, now = Date.now()): Note {
  const meta: Record<NoteField, FieldMeta> = {
    content: { updatedAt: now, updatedBy: tabId },
    tags: { updatedAt: now, updatedBy: tabId },
    needsVerify: { updatedAt: now, updatedBy: tabId },
    verifyComment: { updatedAt: now, updatedBy: tabId }
  };
  return {
    id: newId('note'),
    interviewId,
    content: '',
    tags: [],
    needsVerify: false,
    verifyComment: '',
    createdAt: now,
    updatedAt: now,
    version: 1,
    fieldMeta: meta,
    revisions: []
  };
}

export function createDraft(note: Note): NoteDraft {
  return {
    noteId: note.id,
    ...snapshotOf(note),
    base: snapshotOf(note),
    baseVersion: note.version,
    baseFieldMeta: structuredClone(note.fieldMeta),
    updatedAt: Date.now(),
    dirty: false
  };
}

function valuesEqual(field: NoteField, a: unknown, b: unknown): boolean {
  if (field === 'tags') {
    const x = (a as string[]) ?? [];
    const y = (b as string[]) ?? [];
    return x.length === y.length && x.every((t, i) => t === y[i]);
  }
  return a === b;
}

export function draftChanges(draft: NoteDraft): RevisionChange[] {
  const changes: RevisionChange[] = [];
  for (const field of NOTE_FIELDS) {
    if (!valuesEqual(field, draft[field], draft.base[field])) {
      changes.push({ field, from: draft.base[field], to: draft[field] });
    }
  }
  return changes;
}

export interface CommitResult {
  note: Note;
  conflicts: FieldConflict[];
  revision: Revision | null;
}

/**
 * Commit a draft onto the current committed note.
 * Fields untouched by the other tab since the draft's base are applied
 * directly; fields changed by both sides become manual conflicts.
 */
export function commitDraft(
  committed: Note,
  draft: NoteDraft,
  tabId: string,
  now = Date.now()
): CommitResult {
  const changes = draftChanges(draft);
  const conflicts: FieldConflict[] = [];
  const applied: RevisionChange[] = [];
  const next: Note = structuredClone(committed);

  for (const change of changes) {
    const remoteValue = committed[change.field];
    const remoteChanged = !valuesEqual(change.field, remoteValue, draft.base[change.field]);
    if (remoteChanged && !valuesEqual(change.field, change.to, remoteValue)) {
      conflicts.push({
        id: newId('conflict'),
        noteId: committed.id,
        field: change.field,
        localValue: change.to,
        remoteValue,
        localBy: tabId,
        remoteBy: committed.fieldMeta[change.field].updatedBy,
        at: now
      });
      continue;
    }
    (next[change.field] as unknown) = change.to;
    next.fieldMeta[change.field] = { updatedAt: now, updatedBy: tabId };
    applied.push(change);
  }

  let revision: Revision | null = null;
  if (applied.length > 0) {
    next.version = committed.version + 1;
    next.updatedAt = now;
    revision = {
      id: newId('rev'),
      at: now,
      by: tabId,
      version: next.version,
      changes: applied,
      snapshot: snapshotOf(next)
    };
    next.revisions = [...committed.revisions, revision];
  }

  return { note: next, conflicts, revision };
}

export function resolveConflict(
  committed: Note,
  conflict: FieldConflict,
  choice: 'local' | 'remote',
  tabId: string,
  now = Date.now()
): Note {
  if (choice === 'remote') return committed;
  const next: Note = structuredClone(committed);
  const field = conflict.field;
  (next[field] as unknown) = conflict.localValue;
  next.fieldMeta[field] = { updatedAt: now, updatedBy: tabId };
  next.version = committed.version + 1;
  next.updatedAt = now;
  const revision: Revision = {
    id: newId('rev'),
    at: now,
    by: tabId,
    version: next.version,
    changes: [{ field, from: committed[field], to: conflict.localValue }],
    snapshot: snapshotOf(next)
  };
  next.revisions = [...committed.revisions, revision];
  return next;
}
