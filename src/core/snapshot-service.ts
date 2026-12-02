import type {
  InvalidAttachment,
  InvalidAttachmentReason,
  LiveState,
  RestoreReport,
  Snapshot,
} from '../types';
import { nowIso, randomId } from './ids';
import type { BlobStorePort, SnapshotStorePort } from './ports';
import { SnapshotError } from './ports';

function clone<T>(value: T): T {
  return structuredClone(value);
}

export interface CreateSnapshotInput {
  name: string;
  description?: string;
  baseSnapshotId?: string | null;
}

export async function createSnapshot(
  store: SnapshotStorePort,
  state: LiveState,
  input: CreateSnapshotInput,
): Promise<Snapshot> {
  const name = input.name.trim();
  if (!name) {
    throw new SnapshotError('快照名称不能为空', 'invalid-input');
  }
  const existing = await store.list();
  if (existing.some((snapshot) => snapshot.name === name)) {
    throw new SnapshotError(`已存在同名快照：${name}`, 'duplicate-name');
  }
  const snapshot: Snapshot = {
    id: randomId(),
    name,
    description: input.description?.trim() ?? '',
    createdAt: nowIso(),
    baseSnapshotId: input.baseSnapshotId ?? null,
    itemCount: state.items.length,
    pendingOpCount: state.pendingOps.length,
    attachmentCount: state.attachments.length,
    items: clone(state.items),
    filters: clone(state.filters),
    pendingOps: clone(state.pendingOps),
    attachments: clone(state.attachments),
  };
  await store.put(snapshot);
  return snapshot;
}

export async function collectInvalidAttachments(
  snapshot: Snapshot,
  blobStore: BlobStorePort,
): Promise<InvalidAttachment[]> {
  const records = new Map(snapshot.attachments.map((att) => [att.id, att]));
  const referencedBy = new Map<string, string[]>();
  for (const item of snapshot.items) {
    for (const attachmentId of item.attachmentIds) {
      const titles = referencedBy.get(attachmentId) ?? [];
      titles.push(item.title);
      referencedBy.set(attachmentId, titles);
    }
  }

  const invalid: InvalidAttachment[] = [];
  for (const record of snapshot.attachments) {
    const exists = await blobStore.has(record.id);
    if (!exists) {
      invalid.push({
        attachmentId: record.id,
        name: record.name,
        referencedBy: referencedBy.get(record.id) ?? [],
        reason: 'blob-missing',
      });
    }
  }
  for (const [attachmentId, titles] of referencedBy) {
    if (!records.has(attachmentId)) {
      invalid.push({
        attachmentId,
        name: '（附件元数据缺失）',
        referencedBy: titles,
        reason: 'record-missing' satisfies InvalidAttachmentReason,
      });
    }
  }
  return invalid;
}

export interface RestoreResult {
  state: LiveState;
  report: RestoreReport;
}

export async function restoreSnapshot(
  snapshotStore: SnapshotStorePort,
  blobStore: BlobStorePort,
  snapshotId: string,
): Promise<RestoreResult> {
  const snapshot = await snapshotStore.get(snapshotId);
  if (!snapshot) {
    throw new SnapshotError('快照不存在或已被删除', 'not-found');
  }

  const invalidAttachments = await collectInvalidAttachments(snapshot, blobStore);
  const state: LiveState = {
    items: clone(snapshot.items),
    filters: clone(snapshot.filters),
    pendingOps: clone(snapshot.pendingOps),
    attachments: clone(snapshot.attachments),
  };

  const all = await snapshotStore.list();
  const laterSnapshotsPreserved = all.filter(
    (candidate) =>
      candidate.id !== snapshot.id &&
      candidate.createdAt > snapshot.createdAt,
  ).length;

  const report: RestoreReport = {
    snapshotId: snapshot.id,
    snapshotName: snapshot.name,
    restoredAt: nowIso(),
    replacedItemCount: state.items.length,
    pendingOpCount: state.pendingOps.length,
    laterSnapshotsPreserved,
    invalidAttachments,
  };
  return { state, report };
}
