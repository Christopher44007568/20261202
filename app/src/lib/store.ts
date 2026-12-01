import { derived, get, writable } from 'svelte/store';
import type {
  DraftMirror,
  FieldConflict,
  Filters,
  Interview,
  Note,
  NoteDraft,
  TabUiState,
  WorkspaceData
} from './types';
import {
  defaultUiState,
  loadMirrors,
  loadSessionDrafts,
  loadUiState,
  loadWorkspace,
  newId,
  removeMirror,
  saveMirror,
  saveSessionDrafts,
  saveUiState,
  saveWorkspace
} from './storage';
import { commitDraft, createDraft, createNote, resolveConflict } from './domain';
import { mergeInterviews } from './merge';

const CONFLICTS_KEY = 'inw:conflicts';
const TAB_ID_KEY = 'inw:tabid';
const HEARTBEAT_MS = 1500;
const STALE_MS = 5000;

export const tabId: string = (() => {
  const existing = window.sessionStorage.getItem(TAB_ID_KEY);
  if (existing) return existing;
  const id = newId('tab');
  window.sessionStorage.setItem(TAB_ID_KEY, id);
  return id;
})();

export const tabLabel = tabId.slice(-4);

export const workspace = writable<WorkspaceData>(loadWorkspace());
export const conflicts = writable<FieldConflict[]>(loadConflicts());
export const drafts = writable<Record<string, NoteDraft>>(loadSessionDrafts());
export const ui = writable<TabUiState>(loadUiState());
export const orphanDrafts = writable<DraftMirror[]>([]);

function loadConflicts(): FieldConflict[] {
  try {
    return JSON.parse(window.localStorage.getItem(CONFLICTS_KEY) ?? '[]') as FieldConflict[];
  } catch {
    return [];
  }
}

function saveConflicts(list: FieldConflict[]): void {
  window.localStorage.setItem(CONFLICTS_KEY, JSON.stringify(list));
}

type SyncMessage = { type: 'workspace' | 'conflicts' | 'mirror'; by: string };

const channel: BroadcastChannel | null =
  'BroadcastChannel' in window ? new BroadcastChannel('inw-sync') : null;

function broadcast(type: SyncMessage['type']): void {
  channel?.postMessage({ type, by: tabId } satisfies SyncMessage);
}

function refreshOrphans(): void {
  const now = Date.now();
  orphanDrafts.set(
    loadMirrors().filter(
      (m) =>
        m.tabId !== tabId &&
        now - m.heartbeat > STALE_MS &&
        Object.values(m.drafts).some((d) => d.dirty)
    )
  );
}

function writeMirror(): void {
  const mirror: DraftMirror = {
    tabId,
    tabLabel,
    heartbeat: Date.now(),
    drafts: get(drafts)
  };
  saveMirror(mirror);
}

function mutate(fn: (data: WorkspaceData) => WorkspaceData): WorkspaceData {
  const fresh = loadWorkspace();
  const next = { ...fn(fresh), savedAt: Date.now() };
  saveWorkspace(next);
  workspace.set(next);
  broadcast('workspace');
  return next;
}

export function addInterview(input: {
  title: string;
  name: string;
  role: string;
  organization: string;
  date: string;
}): Interview {
  const now = Date.now();
  const interview: Interview = {
    id: newId('int'),
    title: input.title,
    interviewee: {
      name: input.name,
      role: input.role,
      organization: input.organization
    },
    date: input.date,
    createdAt: now,
    updatedAt: now,
    version: 1,
    mergedFrom: []
  };
  mutate((d) => ({ ...d, interviews: [...d.interviews, interview] }));
  return interview;
}

export function addNote(interviewId: string): Note {
  const note = createNote(interviewId, tabId);
  mutate((d) => ({ ...d, notes: [...d.notes, note] }));
  return note;
}

export function updateDraft(noteId: string, patch: Partial<NoteDraft>): void {
  drafts.update((map) => {
    const existing =
      map[noteId] ??
      (() => {
        const note = get(workspace).notes.find((n) => n.id === noteId);
        return note ? createDraft(note) : null;
      })();
    if (!existing) return map;
    const next: NoteDraft = { ...existing, ...patch, updatedAt: Date.now(), dirty: true };
    const out = { ...map, [noteId]: next };
    saveSessionDrafts(out);
    writeMirror();
    return out;
  });
}

export function ensureDraft(note: Note): void {
  drafts.update((map) => {
    if (map[note.id]) return map;
    const out = { ...map, [note.id]: createDraft(note) };
    saveSessionDrafts(out);
    return out;
  });
}

export function commitNote(noteId: string): void {
  const draft = get(drafts)[noteId];
  if (!draft) return;
  const fresh = loadWorkspace();
  const committed = fresh.notes.find((n) => n.id === noteId);
  if (!committed) return;
  const result = commitDraft(committed, draft, tabId);
  const next = {
    ...fresh,
    notes: fresh.notes.map((n) => (n.id === noteId ? result.note : n)),
    allTags: [...new Set([...fresh.allTags, ...draft.tags])],
    savedAt: Date.now()
  };
  saveWorkspace(next);
  workspace.set(next);
  broadcast('workspace');
  if (result.conflicts.length > 0) {
    const merged = [...loadConflicts(), ...result.conflicts];
    saveConflicts(merged);
    conflicts.set(merged);
    broadcast('conflicts');
  }
  drafts.update((map) => {
    const out = { ...map, [noteId]: { ...createDraft(result.note), dirty: false } };
    saveSessionDrafts(out);
    writeMirror();
    return out;
  });
}

export function resolveFieldConflict(conflictId: string, choice: 'local' | 'remote'): void {
  const conflict = loadConflicts().find((c) => c.id === conflictId);
  if (!conflict) return;
  const fresh = loadWorkspace();
  const note = fresh.notes.find((n) => n.id === conflict.noteId);
  if (note) {
    const resolved = resolveConflict(note, conflict, choice, tabId);
    const next = {
      ...fresh,
      notes: fresh.notes.map((n) => (n.id === note.id ? resolved : n)),
      savedAt: Date.now()
    };
    saveWorkspace(next);
    workspace.set(next);
    broadcast('workspace');
  }
  const remaining = loadConflicts().filter((c) => c.id !== conflictId);
  saveConflicts(remaining);
  conflicts.set(remaining);
  broadcast('conflicts');
}

export function mergeAction(targetId: string, sourceId: string): void {
  mutate((d) => mergeInterviews(d, targetId, sourceId).data);
}

export function setFilters(filters: Filters): void {
  ui.update((state) => {
    const next = { ...state, filters };
    saveUiState(next);
    return next;
  });
}

export function setUi(patch: Partial<TabUiState>): void {
  ui.update((state) => {
    const next = { ...state, ...patch };
    saveUiState(next);
    return next;
  });
}

export function recoverOrphan(mirrorToRecover: DraftMirror): void {
  drafts.update((map) => {
    const out = { ...map };
    for (const [noteId, draft] of Object.entries(mirrorToRecover.drafts)) {
      if (draft.dirty && !out[noteId]?.dirty) out[noteId] = draft;
    }
    saveSessionDrafts(out);
    writeMirror();
    return out;
  });
  removeMirror(mirrorToRecover.tabId);
  refreshOrphans();
}

export function discardOrphan(mirrorToDiscard: DraftMirror): void {
  removeMirror(mirrorToDiscard.tabId);
  refreshOrphans();
}

export function initStore(): () => void {
  const ownMirror = loadMirrors().find((m) => m.tabId === tabId);
  if (ownMirror && Object.keys(get(drafts)).length === 0) {
    drafts.set(ownMirror.drafts);
    saveSessionDrafts(ownMirror.drafts);
  }
  writeMirror();
  refreshOrphans();

  const heartbeat = window.setInterval(() => {
    writeMirror();
    refreshOrphans();
  }, HEARTBEAT_MS);

  const onMessage = (event: MessageEvent<SyncMessage>) => {
    if (event.data.by === tabId) return;
    if (event.data.type === 'workspace') workspace.set(loadWorkspace());
    if (event.data.type === 'conflicts') conflicts.set(loadConflicts());
    if (event.data.type === 'mirror') refreshOrphans();
  };
  channel?.addEventListener('message', onMessage);

  const onStorage = (event: StorageEvent) => {
    if (event.key === 'inw:workspace') workspace.set(loadWorkspace());
    if (event.key === CONFLICTS_KEY) conflicts.set(loadConflicts());
    if (event.key?.startsWith('inw:mirror')) refreshOrphans();
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.clearInterval(heartbeat);
    channel?.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
  };
}

export const selectedInterview = derived([workspace, ui], ([$workspace, $ui]) =>
  $workspace.interviews.find((i) => i.id === $ui.selectedInterviewId) ?? null
);
