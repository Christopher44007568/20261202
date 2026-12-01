import type {
  AttachmentRef,
  ChecklistItem,
  CopyResult,
  DraftSnapshot,
  Snapshot,
  SnapshotSaveResult,
} from '../types'

export interface AttachmentCloneResult {
  attachments: AttachmentRef[]
  missingCount: number
}

export type AttachmentCloner = (
  attachments: AttachmentRef[],
  targetSnapshotId: string,
) => Promise<AttachmentCloneResult>

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function cloneItem(item: ChecklistItem): ChecklistItem {
  return {
    ...item,
    attachments: item.attachments.map((attachment) => ({ ...attachment })),
  }
}

export function cloneItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.map(cloneItem)
}

export function cloneSnapshots(snapshots: Snapshot[]): Snapshot[] {
  return snapshots.map(cloneSnapshot)
}

export function cloneSnapshot(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    items: cloneItems(snapshot.items),
  }
}

export function cloneDraft(draft: DraftSnapshot): DraftSnapshot {
  return {
    ...draft,
    items: cloneItems(draft.items),
  }
}

function attachmentSignature(attachment: AttachmentRef): string {
  return [
    attachment.id,
    attachment.name,
    attachment.mime,
    attachment.size,
    attachment.snapshotId,
    attachment.source,
    attachment.assetPath ?? '',
  ].join('|')
}

export function itemsEqual(
  left: ChecklistItem,
  right: ChecklistItem,
): boolean {
  return (
    left.id === right.id &&
    left.zoneId === right.zoneId &&
    left.title === right.title &&
    left.description === right.description &&
    left.standard === right.standard &&
    left.status === right.status &&
    left.severity === right.severity &&
    left.notes === right.notes &&
    left.assignee === right.assignee &&
    left.attachments.length === right.attachments.length &&
    left.attachments.every(
      (attachment, index) =>
        attachmentSignature(attachment) ===
        attachmentSignature(right.attachments[index]),
    )
  )
}

export type CopyCandidateState = 'available' | 'modified' | 'synced' | 'missing'

export interface CopyCandidate {
  item: ChecklistItem
  state: CopyCandidateState
  attachmentCount: number
}

export function getCopyCandidates(
  sourceItems: ChecklistItem[],
  draftItems: ChecklistItem[],
  baseItems: ChecklistItem[],
): CopyCandidate[] {
  const draftById = new Map(draftItems.map((item) => [item.id, item]))
  const baseById = new Map(baseItems.map((item) => [item.id, item]))

  return sourceItems.map((item) => {
    const current = draftById.get(item.id)
    const baseline = baseById.get(item.id)
    let state: CopyCandidateState

    if (!current) {
      state = 'missing'
    } else if (!baseline || !itemsEqual(current, baseline)) {
      state = 'modified'
    } else if (itemsEqual(current, item)) {
      state = 'synced'
    } else {
      state = 'available'
    }

    return {
      item,
      state,
      attachmentCount: item.attachments.length,
    }
  })
}

export function isCopyable(candidate: CopyCandidate): boolean {
  return candidate.state === 'available' || candidate.state === 'missing'
}

interface CopyItemsOptions {
  sourceItems: ChecklistItem[]
  targetItems: ChecklistItem[]
  baseItems: ChecklistItem[]
  selectedIds: string[]
  targetSnapshotId: string
  now?: string
  cloneAttachments: AttachmentCloner
}

export async function copyItemsSafely({
  sourceItems,
  targetItems,
  baseItems,
  selectedIds,
  targetSnapshotId,
  now = new Date().toISOString(),
  cloneAttachments,
}: CopyItemsOptions): Promise<CopyResult> {
  const baseById = new Map(baseItems.map((item) => [item.id, item]))
  const targetById = new Map(targetItems.map((item) => [item.id, item]))
  const selected = new Set(selectedIds)
  const resultById = new Map<string, ChecklistItem>()
  let copiedItemCount = 0
  let copiedAttachmentCount = 0
  let missingAttachmentCount = 0

  for (const sourceItem of sourceItems) {
    if (!selected.has(sourceItem.id)) continue

    const target = targetById.get(sourceItem.id)
    const baseline = baseById.get(sourceItem.id)
    const modifiedInTarget =
      target && baseline ? !itemsEqual(target, baseline) : Boolean(target)
    if (modifiedInTarget) continue

    const cloned = await cloneAttachments(
      sourceItem.attachments,
      targetSnapshotId,
    )
    missingAttachmentCount += cloned.missingCount
    copiedAttachmentCount += cloned.attachments.length
    copiedItemCount += 1
    resultById.set(sourceItem.id, {
      ...cloneItem(sourceItem),
      attachments: cloned.attachments,
      updatedAt: now,
    })
  }

  const items = targetItems.map((item) => {
    const replacement = resultById.get(item.id)
    if (!replacement) return cloneItem(item)
    resultById.delete(item.id)
    return replacement
  })

  for (const remaining of resultById.values()) {
    items.push(remaining)
  }

  return {
    items,
    copiedItemCount,
    copiedAttachmentCount,
    missingAttachmentCount,
  }
}

interface CreateSnapshotOptions {
  draft: DraftSnapshot
  snapshots: Snapshot[]
  label: string
  note: string
  now?: string
  cloneAttachments: AttachmentCloner
}

export async function createSnapshotFromDraft({
  draft,
  snapshots,
  label,
  note,
  now = new Date().toISOString(),
  cloneAttachments,
}: CreateSnapshotOptions): Promise<SnapshotSaveResult> {
  const snapshotId = createId('snap')
  let missingAttachmentCount = 0
  const items: ChecklistItem[] = []

  for (const item of draft.items) {
    const cloned = await cloneAttachments(item.attachments, snapshotId)
    missingAttachmentCount += cloned.missingCount
    items.push({
      ...cloneItem(item),
      attachments: cloned.attachments,
      updatedAt: item.updatedAt,
    })
  }

  const version =
    snapshots.reduce((max, snapshot) => Math.max(max, snapshot.version), 0) + 1
  const snapshot = freezeSnapshot({
    id: snapshotId,
    version,
    label,
    createdAt: now,
    inspector: '林知夏',
    note,
    parentId: draft.baseSnapshotId,
    items,
  })

  return { snapshot, missingAttachmentCount }
}

export function freezeSnapshot(snapshot: Snapshot): Snapshot {
  for (const item of snapshot.items) {
    Object.freeze(item.attachments)
    for (const attachment of item.attachments) {
      Object.freeze(attachment)
    }
    Object.freeze(item)
  }
  Object.freeze(snapshot.items)
  return Object.freeze(snapshot)
}
