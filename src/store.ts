import {
  applyStepAction,
  clone,
  createId,
  createSeedState,
  registerDraftConflict,
  resolveConflict,
  saveNote,
} from './domain';
import type {
  ConflictResolution,
  LocalDraft,
  NoteRecord,
  ResolutionResult,
  SaveNoteResult,
  SharedState,
  StepActionKind,
  StepActionResult,
} from './types';

export const STORAGE_KEY = 'protocol-execution-state-v1';
export const CHANNEL_NAME = 'protocol-execution-live-v1';

export const TAB_ID_KEY = 'protocol-execution-tab-id';
const DRAFT_KEY_PREFIX = 'protocol-execution-drafts';
const WRITE_LOCK = 'protocol-execution-state-write-v1';

export type StateOrigin = 'local' | 'remote' | 'storage' | 'initial';

export interface StoreChange {
  origin: StateOrigin;
  state: SharedState;
  conflictResolvedSteps: string[];
}

export interface StoreNotice {
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

interface LiveMessage {
  sourceId: string;
  state: SharedState;
}

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // A private browsing quota failure should not prevent the run from working.
  }
}

function parseState(raw: string | null): SharedState | null {
  if (!raw) return null;
  try {
    const candidate = JSON.parse(raw) as Partial<SharedState>;
    if (
      candidate.schemaVersion !== 1 ||
      typeof candidate.revision !== 'number' ||
      !candidate.protocol ||
      !candidate.steps ||
      !candidate.notes ||
      !Array.isArray(candidate.conflicts)
    ) {
      return null;
    }
    return candidate as SharedState;
  } catch {
    return null;
  }
}

function draftFromNote(note: NoteRecord, updatedAt: string): LocalDraft {
  return {
    stepId: note.stepId,
    text: note.text,
    baseRevision: note.revision,
    baseText: note.text,
    updatedAt,
  };
}

export class ExecutionStore {
  readonly tabId: string;
  readonly tabLabel: string;

  private state: SharedState;
  private drafts = new Map<string, LocalDraft>();
  private stateListeners = new Set<(change: StoreChange) => void>();
  private noticeListeners = new Set<(notice: StoreNotice) => void>();
  private channel: BroadcastChannel | null = null;
  private conflictCheckRunning = false;

  constructor() {
    let existingTab = readSession(TAB_ID_KEY);
    if (!existingTab) {
      existingTab = createId('tab');
      writeSession(TAB_ID_KEY, existingTab);
    }
    this.tabId = existingTab;
    this.tabLabel = `标签页 ${this.tabId.slice(-4).toUpperCase()}`;

    this.state = this.readSharedState() ?? createSeedState();
    this.writeSharedState(this.state);
    this.loadDrafts();
    this.attachListeners();
    this.reconcileDrafts();
  }

  getState(): SharedState {
    return this.state;
  }

  getDraft(stepId: string): LocalDraft | undefined {
    const draft = this.drafts.get(stepId);
    return draft ? { ...draft } : undefined;
  }

  subscribe(listener: (change: StoreChange) => void): () => void {
    this.stateListeners.add(listener);
    listener({ origin: 'initial', state: this.state, conflictResolvedSteps: [] });
    return () => this.stateListeners.delete(listener);
  }

  subscribeNotices(listener: (notice: StoreNotice) => void): () => void {
    this.noticeListeners.add(listener);
    return () => this.noticeListeners.delete(listener);
  }

  setDraft(stepId: string, text: string): void {
    const note = this.state.notes[stepId];
    if (!note) return;

    const existing = this.drafts.get(stepId);
    const draft: LocalDraft = {
      stepId,
      text,
      baseRevision: existing?.baseRevision ?? note.revision,
      baseText: existing?.baseText ?? note.text,
      updatedAt: new Date().toISOString(),
    };
    this.drafts.set(stepId, draft);
    this.persistDrafts();
    this.stateListeners.forEach((listener) =>
      listener({
        origin: 'local',
        state: this.state,
        conflictResolvedSteps: [],
      }),
    );
  }

  discardDraft(stepId: string): void {
    this.drafts.delete(stepId);
    this.persistDrafts();
    this.stateListeners.forEach((listener) =>
      listener({
        origin: 'local',
        state: this.state,
        conflictResolvedSteps: [],
      }),
    );
  }

  async actionStep(
    stepId: string,
    action: StepActionKind,
    note = '',
  ): Promise<StepActionResult> {
    return this.mutate((latest) => {
      const output = applyStepAction(
        latest,
        stepId,
        action,
        this.tabLabel,
        note,
      );
      return { state: output.state, value: output.result };
    });
  }

  async saveDraft(stepId: string): Promise<SaveNoteResult> {
    const note = this.state.notes[stepId];
    const draft =
      this.drafts.get(stepId) ?? (note ? draftFromNote(note, new Date().toISOString()) : undefined);
    if (!note || !draft) {
      return { outcome: 'unchanged', message: '未找到可保存的备注。' };
    }

    const result = await this.mutate((latest) => {
      const output = saveNote(
        latest,
        stepId,
        draft.text,
        draft.baseRevision,
        this.tabLabel,
      );
      return { state: output.state, value: output.result };
    });

    if (result.outcome === 'saved' && result.noteRevision) {
      const savedNote = this.state.notes[stepId];
      this.drafts.set(stepId, {
        stepId,
        text: savedNote.text,
        baseRevision: savedNote.revision,
        baseText: savedNote.text,
        updatedAt: savedNote.updatedAt,
      });
      this.persistDrafts();
      this.emitState('local');
    }

    if (result.outcome === 'unchanged') {
      this.drafts.set(stepId, draftFromNote(this.state.notes[stepId], new Date().toISOString()));
      this.persistDrafts();
      this.emitState('local');
    }

    return result;
  }

  async resolveNoteConflict(
    conflictId: string,
    resolution: ConflictResolution,
  ): Promise<ResolutionResult> {
    return this.mutate((latest) => {
      const conflict = latest.conflicts.find((item) => item.id === conflictId);
      const output = resolveConflict(
        latest,
        conflictId,
        resolution,
        this.tabLabel,
      );
      if (output.state && conflict) {
        this.drafts.delete(conflict.stepId);
        this.persistDrafts();
      }
      return { state: output.state, value: output.result };
    });
  }

  openSecondTab(): void {
    const url = new URL(window.location.href);
    url.hash = 'second-tab';
    window.open(url.toString(), '_blank', 'noopener');
  }

  private readSharedState(): SharedState | null {
    try {
      return parseState(localStorage.getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }

  private writeSharedState(state: SharedState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      this.notify({
        tone: 'error',
        message: '浏览器存储不可用，本次操作可能无法在其他标签页保留。',
      });
    }
  }

  private loadDrafts(): void {
    const raw = readSession(`${DRAFT_KEY_PREFIX}:${this.tabId}`);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as LocalDraft[];
      for (const draft of parsed) {
        if (
          typeof draft.stepId === 'string' &&
          typeof draft.text === 'string' &&
          typeof draft.baseRevision === 'number' &&
          typeof draft.baseText === 'string'
        ) {
          this.drafts.set(draft.stepId, draft);
        }
      }
    } catch {
      // Ignore malformed local drafts rather than clearing the shared run.
    }
  }

  private persistDrafts(): void {
    writeSession(
      `${DRAFT_KEY_PREFIX}:${this.tabId}`,
      JSON.stringify([...this.drafts.values()]),
    );
  }

  private attachListeners(): void {
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener('message', (event: MessageEvent<LiveMessage>) => {
        if (event.data?.sourceId === this.tabId) return;
        this.acceptSharedState(event.data?.state, 'remote');
      });
    }

    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      this.acceptSharedState(parseState(event.newValue), 'storage');
    });
  }

  private acceptSharedState(
    incoming: SharedState | null,
    origin: StateOrigin,
  ): void {
    if (!incoming || incoming.revision < this.state.revision) return;
    if (incoming.revision === this.state.revision) return;
    this.commitIncoming(incoming, origin);
  }

  private commitIncoming(incoming: SharedState, origin: StateOrigin): void {
    const previous = this.state;
    const previousConflictSteps = new Set(
      previous.conflicts
        .filter((conflict) => conflict.status === 'unresolved')
        .map((conflict) => conflict.stepId),
    );
    const nextConflictSteps = new Set(
      incoming.conflicts
        .filter((conflict) => conflict.status === 'unresolved')
        .map((conflict) => conflict.stepId),
    );
    const conflictResolvedSteps = [...previousConflictSteps].filter(
      (stepId) => !nextConflictSteps.has(stepId),
    );

    this.state = clone(incoming);

    for (const stepId of conflictResolvedSteps) {
      this.drafts.delete(stepId);
    }
    if (conflictResolvedSteps.length > 0) {
      this.persistDrafts();
      this.notify({
        tone: 'info',
        message: '备注冲突已由另一标签页处理，当前共享版本已更新。',
      });
    }

    this.reconcileDrafts();
    this.emitState(origin, conflictResolvedSteps);

    if (this.hasStaleDirtyDrafts()) {
      void this.detectDraftConflicts();
    }
  }

  private reconcileDrafts(): void {
    for (const [stepId, draft] of this.drafts) {
      const note = this.state.notes[stepId];
      if (!note) {
        this.drafts.delete(stepId);
        continue;
      }

      if (draft.text === draft.baseText) {
        this.drafts.set(stepId, draftFromNote(note, draft.updatedAt));
        continue;
      }

      if (draft.text === note.text) {
        this.drafts.set(stepId, {
          ...draft,
          baseText: note.text,
          baseRevision: note.revision,
        });
      }
    }
    this.persistDrafts();
  }

  private hasStaleDirtyDrafts(): boolean {
    return [...this.drafts.values()].some((draft) => {
      const note = this.state.notes[draft.stepId];
      return (
        note &&
        draft.text !== draft.baseText &&
        draft.text !== note.text &&
        draft.baseRevision !== note.revision
      );
    });
  }

  private async detectDraftConflicts(): Promise<void> {
    if (this.conflictCheckRunning) return;
    this.conflictCheckRunning = true;
    try {
      const candidates = [...this.drafts.values()].filter((draft) => {
        const note = this.state.notes[draft.stepId];
        return (
          note &&
          draft.text !== draft.baseText &&
          draft.text !== note.text &&
          draft.baseRevision !== note.revision
        );
      });

      for (const draft of candidates) {
        const conflictId = await this.mutate((latest) => {
          const output = registerDraftConflict(
            latest,
            draft.stepId,
            draft.text,
            draft.baseRevision,
            this.tabLabel,
          );
          return { state: output.state, value: output.conflictId };
        });
        if (conflictId) {
          this.notify({
            tone: 'warning',
            message: '检测到同一备注存在另一版本，已暂停写入并保留本地草稿。',
          });
        }
      }
    } finally {
      this.conflictCheckRunning = false;
    }
  }

  private async mutate<T>(
    updater: (latest: SharedState) => { state?: SharedState; value: T },
  ): Promise<T> {
    return this.withWriteLock(async () => {
      const latest = this.readSharedState() ?? this.state;
      const output = updater(latest);
      if (output.state) {
        this.writeSharedState(output.state);
        this.channel?.postMessage({
          sourceId: this.tabId,
          state: output.state,
        } satisfies LiveMessage);
        this.commitIncoming(clone(output.state), 'local');
      }
      return output.value;
    });
  }

  private withWriteLock<T>(callback: () => Promise<T> | T): Promise<T> {
    const locks = 'locks' in navigator ? navigator.locks : undefined;
    if (locks) {
      return locks.request(WRITE_LOCK, callback);
    }
    return Promise.resolve(callback());
  }

  private emitState(
    origin: StateOrigin,
    conflictResolvedSteps: string[] = [],
  ): void {
    const change: StoreChange = {
      origin,
      state: this.state,
      conflictResolvedSteps,
    };
    this.stateListeners.forEach((listener) => listener(change));
  }

  private notify(notice: StoreNotice): void {
    this.noticeListeners.forEach((listener) => listener(notice));
  }
}
