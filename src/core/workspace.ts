import { applyOp } from "./reduce";
import type { KVStorage } from "./storage";
import type { Draft, OpPayload, QueuedOp, WorkspaceState } from "./types";
import { emptyState } from "./types";

const LOG_KEY = "gsw.oplog.v1";
const DRAFTS_KEY = "gsw.drafts.v1";

export function newId(): string {
  const c = globalThis.crypto;
  if (c && "randomUUID" in c) return c.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Durable offline workspace engine.
 *
 * Every edit is appended to a persistent write-ahead op log BEFORE it is
 * applied to the in-memory state. localStorage writes are synchronous, so a
 * refresh, tab close or crash can never lose a queued edit. On boot the log
 * is replayed; application is idempotent (opId dedupe + upsert by stable
 * entity id), so replaying the same queue twice produces no duplicates.
 */
export class Workspace {
  private storage: KVStorage;
  private log: QueuedOp[] = [];
  private state: WorkspaceState = emptyState();
  private drafts: Record<string, Draft> = {};
  private listeners = new Set<() => void>();
  private opIdsInLog = new Set<string>();

  constructor(storage: KVStorage) {
    this.storage = storage;
    this.recover();
  }

  private recover(): void {
    const rawLog = this.storage.getItem(LOG_KEY);
    if (rawLog) {
      try {
        const parsed = JSON.parse(rawLog) as QueuedOp[];
        for (const qop of parsed) {
          if (this.opIdsInLog.has(qop.opId)) continue;
          this.opIdsInLog.add(qop.opId);
          this.log.push(qop);
        }
      } catch {
        // Corrupted log: start clean rather than crash the offline session.
      }
    }
    // Replay pending ops (and harmlessly re-replay applied ones).
    for (const qop of this.log) {
      if (applyOp(this.state, qop)) qop.status = "applied";
    }
    this.persistLog();
    const rawDrafts = this.storage.getItem(DRAFTS_KEY);
    if (rawDrafts) {
      try {
        this.drafts = JSON.parse(rawDrafts) as Record<string, Draft>;
      } catch {
        this.drafts = {};
      }
    }
  }

  private persistLog(): void {
    this.storage.setItem(LOG_KEY, JSON.stringify(this.log));
  }

  private persistDrafts(): void {
    this.storage.setItem(DRAFTS_KEY, JSON.stringify(this.drafts));
  }

  /**
   * Enqueue an edit. The op is durably persisted first, then applied.
   * Re-enqueueing an opId that is already in the log is a no-op, so
   * double-clicks or retried submissions can never duplicate a record.
   */
  enqueue(payload: OpPayload, opId: string = newId()): string {
    if (this.opIdsInLog.has(opId)) return opId;
    const qop: QueuedOp = { opId, createdAt: Date.now(), payload, status: "pending" };
    this.opIdsInLog.add(opId);
    this.log.push(qop);
    this.persistLog(); // write-ahead: durable before applying
    if (applyOp(this.state, qop)) {
      qop.status = "applied";
      this.persistLog();
    }
    this.emit();
    return opId;
  }

  getState(): WorkspaceState {
    return this.state;
  }

  getQueue(): readonly QueuedOp[] {
    return this.log;
  }

  pendingCount(): number {
    return this.log.filter((q) => q.status === "pending").length;
  }

  saveDraft(draft: Draft): void {
    this.drafts[draft.pointId] = draft;
    this.persistDrafts();
  }

  getDraft(pointId: string): Draft | undefined {
    return this.drafts[pointId];
  }

  clearDraft(pointId: string): void {
    if (pointId in this.drafts) {
      delete this.drafts[pointId];
      this.persistDrafts();
    }
  }

  getDrafts(): Record<string, Draft> {
    return this.drafts;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
