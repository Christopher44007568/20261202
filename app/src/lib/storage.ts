import type { DraftMirror, TabUiState, WorkspaceData } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

const WORKSPACE_KEY = 'inw:workspace';
const UI_KEY = 'inw:ui';
const DRAFTS_SESSION_KEY = 'inw:drafts';
const MIRROR_PREFIX = 'inw:mirror:';

function local(): StorageLike {
  return window.localStorage;
}

function session(): StorageLike {
  return window.sessionStorage;
}

export function emptyWorkspace(): WorkspaceData {
  return { interviews: [], notes: [], allTags: [], savedAt: 0 };
}

export function loadWorkspace(store: StorageLike = local()): WorkspaceData {
  const raw = store.getItem(WORKSPACE_KEY);
  if (!raw) return emptyWorkspace();
  try {
    const parsed = JSON.parse(raw) as WorkspaceData;
    return {
      interviews: parsed.interviews ?? [],
      notes: parsed.notes ?? [],
      allTags: parsed.allTags ?? [],
      savedAt: parsed.savedAt ?? 0
    };
  } catch {
    return emptyWorkspace();
  }
}

export function saveWorkspace(data: WorkspaceData, store: StorageLike = local()): void {
  store.setItem(WORKSPACE_KEY, JSON.stringify(data));
}

export function defaultUiState(): TabUiState {
  return {
    filters: { query: '', tags: [], onlyNeedsVerify: false },
    selectedInterviewId: null,
    cursors: {},
    scroll: { list: 0, editor: 0 },
    focusedNoteId: null
  };
}

export function loadUiState(store: StorageLike = session()): TabUiState {
  const raw = store.getItem(UI_KEY);
  if (!raw) return defaultUiState();
  try {
    const parsed = JSON.parse(raw) as Partial<TabUiState>;
    const base = defaultUiState();
    return {
      filters: { ...base.filters, ...(parsed.filters ?? {}) },
      selectedInterviewId: parsed.selectedInterviewId ?? null,
      cursors: parsed.cursors ?? {},
      scroll: { ...base.scroll, ...(parsed.scroll ?? {}) },
      focusedNoteId: parsed.focusedNoteId ?? null
    };
  } catch {
    return defaultUiState();
  }
}

export function saveUiState(state: TabUiState, store: StorageLike = session()): void {
  store.setItem(UI_KEY, JSON.stringify(state));
}

export function mirrorKey(tabId: string): string {
  return MIRROR_PREFIX + tabId;
}

export function saveMirror(mirror: DraftMirror, store: StorageLike = local()): void {
  store.setItem(mirrorKey(mirror.tabId), JSON.stringify(mirror));
}

export function removeMirror(tabId: string, store: StorageLike = local()): void {
  store.removeItem(mirrorKey(tabId));
}

export function loadMirrors(store: StorageLike = local()): DraftMirror[] {
  const out: DraftMirror[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !key.startsWith(MIRROR_PREFIX)) continue;
    const raw = store.getItem(key);
    if (!raw) continue;
    try {
      out.push(JSON.parse(raw) as DraftMirror);
    } catch {
      // ignore corrupt mirror
    }
  }
  return out;
}

export function saveSessionDrafts(
  drafts: DraftMirror['drafts'],
  store: StorageLike = session()
): void {
  store.setItem(DRAFTS_SESSION_KEY, JSON.stringify(drafts));
}

export function loadSessionDrafts(
  store: StorageLike = session()
): DraftMirror['drafts'] {
  const raw = store.getItem(DRAFTS_SESSION_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as DraftMirror['drafts'];
  } catch {
    return {};
  }
}

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
