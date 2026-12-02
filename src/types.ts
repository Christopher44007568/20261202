export type ReviewStatus =
  | 'pending'
  | 'in-review'
  | 'approved'
  | 'rejected'
  | 'changes-requested';

export type Priority = 'low' | 'medium' | 'high';

export interface WorkItem {
  id: string;
  title: string;
  author: string;
  status: ReviewStatus;
  priority: Priority;
  tags: string[];
  notes: string;
  attachmentIds: string[];
  updatedAt: string;
}

export interface FilterState {
  text: string;
  statuses: ReviewStatus[];
  priorities: Priority[];
  tags: string[];
  sortBy: 'updatedAt' | 'title' | 'priority';
  sortDir: 'asc' | 'desc';
}

export type PendingOpType =
  | 'approve'
  | 'reject'
  | 'request-changes'
  | 'set-status'
  | 'add-tag'
  | 'remove-tag'
  | 'delete-item';

export interface PendingOperation {
  id: string;
  type: PendingOpType;
  targetItemId: string;
  targetTitle: string;
  payload?: Record<string, string>;
  note: string;
  createdAt: string;
}

export interface AttachmentRecord {
  id: string;
  name: string;
  mime: string;
  size: number;
  hash: string;
  createdAt: string;
}

export interface LiveState {
  items: WorkItem[];
  filters: FilterState;
  pendingOps: PendingOperation[];
  attachments: AttachmentRecord[];
}

export interface SnapshotMeta {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  baseSnapshotId: string | null;
  itemCount: number;
  pendingOpCount: number;
  attachmentCount: number;
}

export interface Snapshot extends SnapshotMeta {
  items: WorkItem[];
  filters: FilterState;
  pendingOps: PendingOperation[];
  attachments: AttachmentRecord[];
}

export type InvalidAttachmentReason = 'blob-missing' | 'record-missing';

export interface InvalidAttachment {
  attachmentId: string;
  name: string;
  referencedBy: string[];
  reason: InvalidAttachmentReason;
}

export interface RestoreReport {
  snapshotId: string;
  snapshotName: string;
  restoredAt: string;
  replacedItemCount: number;
  pendingOpCount: number;
  laterSnapshotsPreserved: number;
  invalidAttachments: InvalidAttachment[];
}

export interface FieldChange {
  field: string;
  label: string;
  before: unknown;
  after: unknown;
}

export interface ItemChange {
  itemId: string;
  title: string;
  fields: FieldChange[];
}

export interface SnapshotDiff {
  a: SnapshotMeta;
  b: SnapshotMeta;
  itemsAdded: WorkItem[];
  itemsRemoved: WorkItem[];
  itemsChanged: ItemChange[];
  filtersChanged: boolean;
  filterChanges: FieldChange[];
  pendingAdded: PendingOperation[];
  pendingRemoved: PendingOperation[];
  attachmentsAdded: AttachmentRecord[];
  attachmentsRemoved: AttachmentRecord[];
}
