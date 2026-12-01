import {
  addNote,
  createManualVersion,
  deleteNote,
  markNoteReviewed,
  reattachNote,
  restoreVersion,
  setActiveParagraph,
  updateParagraphField
} from './operations';
import type { NewNoteInput, RestoreSummary } from './operations';
import { createSeedWorkspace } from './seed';
import type { NoteKind, TextField, Workspace } from './types';

export const STORAGE_KEY = 'margin.workspace.v1';

function isValidWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Workspace>;
  return (
    candidate.schemaVersion === 1 &&
    Array.isArray(candidate.paragraphs) &&
    Array.isArray(candidate.notes) &&
    Array.isArray(candidate.versions) &&
    Boolean(candidate.document)
  );
}

function loadWorkspace(): Workspace {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (isValidWorkspace(parsed)) return parsed;
    }
  } catch (error) {
    console.warn('无法读取本地工作区，已载入示例数据。', error);
  }

  const initial = createSeedWorkspace();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch (error) {
    console.warn('无法写入初始示例数据。', error);
  }
  return initial;
}

function nowIso(): string {
  return new Date().toISOString();
}

let workspace = $state<Workspace>(loadWorkspace());
let saveState = $state<'saved' | 'saving' | 'error'>('saved');
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function persist(): void {
  saveState = 'saving';
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
      saveState = 'saved';
    } catch (error) {
      console.error('本地保存失败。', error);
      saveState = 'error';
    }
  }, 120);
}

function commit(next: Workspace): void {
  workspace = next;
  persist();
}

export const workspaceStore = {
  get current(): Workspace {
    return workspace;
  },
  get saveState(): typeof saveState {
    return saveState;
  }
};

export function updateParagraph(
  paragraphId: string,
  field: TextField,
  value: string
): void {
  commit(updateParagraphField(workspace, paragraphId, field, value, nowIso()));
}

export function selectParagraph(paragraphId: string): void {
  commit(setActiveParagraph(workspace, paragraphId, nowIso()));
}

export function addWorkspaceNote(input: NewNoteInput): void {
  commit(addNote(workspace, input, nowIso()));
}

export function reviewNote(noteId: string): void {
  commit(markNoteReviewed(workspace, noteId, nowIso()));
}

export function removeNote(noteId: string): void {
  commit(deleteNote(workspace, noteId, nowIso()));
}

export function reanchorNote(noteId: string): void {
  commit(reattachNote(workspace, noteId, nowIso()));
}

export function saveSnapshot(label: string): void {
  commit(createManualVersion(workspace, label, nowIso()).workspace);
}

export function restoreSnapshot(versionId: string): RestoreSummary {
  const result = restoreVersion(workspace, versionId, nowIso());
  commit(result.workspace);
  return result.summary;
}

export function resetWorkspace(): void {
  commit(createSeedWorkspace());
}

export function exportWorkspace(): void {
  const payload = JSON.stringify(workspace, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `margin-${workspace.document.projectCode}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const noteKindLabels: Record<NoteKind, string> = {
  term: '术语',
  question: '疑问',
  suggestion: '建议'
};
