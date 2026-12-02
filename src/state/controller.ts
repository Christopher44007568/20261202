import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type {
  AttachmentRecord,
  FilterState,
  LiveState,
  PendingOpType,
  RestoreReport,
  Snapshot,
  SnapshotDiff,
  WorkItem,
} from '../types';
import { DEFAULT_FILTERS } from '../core/filters';
import { compareSnapshots } from '../core/diff';
import {
  createSnapshot,
  restoreSnapshot,
} from '../core/snapshot-service';
import {
  applyPendingOperations,
  cancelOperation,
  enqueueOperation,
} from '../core/pending-ops';
import { hashBlob, nowIso, randomId } from '../core/ids';
import type {
  BlobStorePort,
  SnapshotStorePort,
  StateStorePort,
} from '../core/ports';
import { SnapshotError } from '../core/ports';
import { buildSeedBlobs, buildSeedState } from '../core/seed';

export interface ControllerOptions {
  stateStore: StateStorePort;
  snapshotStore: SnapshotStorePort;
  blobStore: BlobStorePort;
}

export class ReviewController implements ReactiveController {
  state: LiveState = {
    items: [],
    filters: { ...DEFAULT_FILTERS },
    pendingOps: [],
    attachments: [],
  };
  snapshots: Snapshot[] = [];
  lastReport: RestoreReport | null = null;
  busy = false;
  private readonly hosts = new Set<ReactiveControllerHost>();
  private readonly stateStore: StateStorePort;
  private readonly snapshotStore: SnapshotStorePort;
  private readonly blobStore: BlobStorePort;

  constructor(host: ReactiveControllerHost, options: ControllerOptions) {
    host.addController(this);
    this.hosts.add(host);
    this.stateStore = options.stateStore;
    this.snapshotStore = options.snapshotStore;
    this.blobStore = options.blobStore;
  }

  hostConnected(): void {}

  registerHost(host: ReactiveControllerHost): void {
    if (!this.hosts.has(host)) {
      host.addController(this);
      this.hosts.add(host);
      host.requestUpdate();
    }
  }

  private notify(): void {
    for (const host of this.hosts) {
      host.requestUpdate();
    }
  }

  private async persist(): Promise<void> {
    await this.stateStore.put(this.state);
  }

  private async refreshSnapshots(): Promise<void> {
    this.snapshots = await this.snapshotStore.list();
  }

  async init(): Promise<void> {
    const saved = await this.stateStore.get();
    if (saved) {
      this.state = saved;
    } else {
      await this.seed();
    }
    await this.refreshSnapshots();
    this.notify();
  }

  private async seed(): Promise<void> {
    const createdAt = nowIso();
    const records: AttachmentRecord[] = [];
    const seedBlobs = buildSeedBlobs([
      {
        id: 'seed-att-1',
        name: '访问控制矩阵.txt',
        mime: 'text/plain',
        size: 0,
        hash: 'seed-att-1',
        createdAt,
      },
      {
        id: 'seed-att-2',
        name: '审阅检查清单.txt',
        mime: 'text/plain',
        size: 0,
        hash: 'seed-att-2',
        createdAt,
      },
    ]);
    for (const seed of seedBlobs) {
      const blob = new Blob([seed.text], { type: 'text/plain' });
      const hash = await hashBlob(blob);
      const record: AttachmentRecord = {
        ...seed.attachment,
        id: hash,
        hash,
        size: blob.size,
      };
      records.push(record);
      await this.blobStore.put(hash, blob);
    }
    this.state = buildSeedState(records, records.map((record) => record.id));
    await this.persist();
  }

  setFilters(patch: Partial<FilterState>): void {
    this.state.filters = { ...this.state.filters, ...patch };
    void this.persist().then(() => this.notify());
    this.notify();
  }

  resetFilters(): void {
    this.setFilters({ ...DEFAULT_FILTERS });
  }

  updateItem(itemId: string, patch: Partial<WorkItem>): void {
    const item = this.state.items.find((candidate) => candidate.id === itemId);
    if (!item) return;
    Object.assign(item, patch, { updatedAt: nowIso() });
    void this.persist().then(() => this.notify());
    this.notify();
  }

  enqueue(type: PendingOpType, itemId: string, payload?: Record<string, string>): void {
    enqueueOperation(this.state, type, itemId, payload);
    void this.persist().then(() => this.notify());
    this.notify();
  }

  cancelOp(opId: string): void {
    cancelOperation(this.state, opId);
    void this.persist().then(() => this.notify());
    this.notify();
  }

  applyOps(): void {
    applyPendingOperations(this.state);
    void this.persist().then(() => this.notify());
    this.notify();
  }

  clearOps(): void {
    this.state.pendingOps = [];
    void this.persist().then(() => this.notify());
    this.notify();
  }

  async addAttachment(itemId: string, file: File): Promise<void> {
    const hash = await hashBlob(file);
    if (!(await this.blobStore.has(hash))) {
      await this.blobStore.put(hash, file);
    }
    if (!this.state.attachments.some((record) => record.id === hash)) {
      this.state.attachments.push({
        id: hash,
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        hash,
        createdAt: nowIso(),
      });
    }
    const item = this.state.items.find((candidate) => candidate.id === itemId);
    if (item && !item.attachmentIds.includes(hash)) {
      item.attachmentIds.push(hash);
      item.updatedAt = nowIso();
    }
    await this.persist();
    this.notify();
  }

  async openAttachment(attachmentId: string): Promise<void> {
    const blob = await this.blobStore.get(attachmentId);
    if (!blob) throw new Error('附件内容缺失（失效引用）');
    const url = URL.createObjectURL(blob);
    const record = this.state.attachments.find((att) => att.id === attachmentId);
    const link = document.createElement('a');
    link.href = url;
    link.download = record?.name ?? attachmentId;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async hasBlob(attachmentId: string): Promise<boolean> {
    return this.blobStore.has(attachmentId);
  }

  async takeSnapshot(name: string, description: string): Promise<Snapshot> {
    const snapshot = await createSnapshot(this.snapshotStore, this.state, {
      name,
      description,
    });
    await this.refreshSnapshots();
    this.notify();
    return snapshot;
  }

  async deleteSnapshot(snapshotId: string): Promise<void> {
    await this.snapshotStore.delete(snapshotId);
    await this.refreshSnapshots();
    this.notify();
  }

  async restore(snapshotId: string): Promise<RestoreReport> {
    const { state, report } = await restoreSnapshot(
      this.snapshotStore,
      this.blobStore,
      snapshotId,
    );
    this.state = state;
    this.lastReport = report;
    await this.persist();
    await this.refreshSnapshots();
    this.notify();
    return report;
  }

  dismissReport(): void {
    this.lastReport = null;
    this.notify();
  }

  async diff(aId: string, bId: string): Promise<SnapshotDiff> {
    const [a, b] = await Promise.all([
      this.snapshotStore.get(aId),
      this.snapshotStore.get(bId),
    ]);
    if (!a || !b) throw new SnapshotError('快照不存在', 'not-found');
    return compareSnapshots(a, b);
  }

  get currentSnapshotBase(): string | null {
    return this.lastReport?.snapshotId ?? null;
  }

  addItem(input: { title: string; author: string; priority: WorkItem['priority'] }): void {
    this.state.items.push({
      id: randomId(),
      title: input.title.trim(),
      author: input.author.trim() || '未署名',
      status: 'pending',
      priority: input.priority,
      tags: [],
      notes: '',
      attachmentIds: [],
      updatedAt: nowIso(),
    });
    void this.persist().then(() => this.notify());
    this.notify();
  }
}
