import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import type { AttachmentCloner, AttachmentCloneResult } from './snapshots'
import {
  cloneItems,
  copyItemsSafely,
  createSnapshotFromDraft,
  getCopyCandidates,
} from './snapshots'

function fakeCloner(missingAttachmentId?: string): AttachmentCloner {
  return async (attachments, targetSnapshotId): Promise<AttachmentCloneResult> => {
    const available = attachments.filter(
      (attachment) => attachment.id !== missingAttachmentId,
    )
    return {
      attachments: available.map((attachment) => ({
        ...attachment,
        id: `copied-${attachment.id}`,
        snapshotId: targetSnapshotId,
        source: 'upload',
        assetPath: undefined,
      })),
      missingCount: attachments.length - available.length,
    }
  }
}

describe('snapshot copy workflow', () => {
  it('copies only unchanged target items and keeps edited fields intact', async () => {
    const { snapshots } = createSeedState()
    const source = snapshots[0]
    const baseItems = structuredClone(snapshots[1].items)
    const current = structuredClone(snapshots[1])
    const edited = current.items.find((item) => item.id === 'entry-door')!
    edited.notes = '本轮新记录：门把手高度需要复测。'
    edited.status = 'pending'
    const sourceBefore = structuredClone(source.items)
    const targetBefore = cloneItems(current.items)

    const result = await copyItemsSafely({
      sourceItems: source.items,
      targetItems: current.items,
      baseItems,
      selectedIds: source.items.map((item) => item.id),
      targetSnapshotId: 'draft-target',
      cloneAttachments: fakeCloner(),
    })

    const copiedEdited = result.items.find((item) => item.id === 'entry-door')!
    const copiedUnchanged = result.items.find(
      (item) => item.id === 'entry-approach',
    )!
    expect(copiedEdited.notes).toBe('本轮新记录：门把手高度需要复测。')
    expect(copiedEdited.status).toBe('pending')
    expect(copiedUnchanged.notes).toBe(source.items[0].notes)
    expect(result.copiedItemCount).toBe(source.items.length - 1)
    expect(source.items).toEqual(sourceBefore)
    expect(current.items).toEqual(targetBefore)
  })

  it('drops missing attachments and rewrites every remaining reference', async () => {
    const { snapshots } = createSeedState()
    const source = snapshots[1]
    const base = structuredClone(source)
    const target = cloneItems(source.items)

    const result = await copyItemsSafely({
      sourceItems: source.items,
      targetItems: target,
      baseItems: base.items,
      selectedIds: source.items.map((item) => item.id),
      targetSnapshotId: 'draft-target',
      cloneAttachments: fakeCloner('att-grab-bar'),
    })

    const allAttachments = result.items.flatMap((item) => item.attachments)
    expect(result.missingAttachmentCount).toBe(1)
    expect(result.copiedAttachmentCount).toBe(4)
    expect(allAttachments).toHaveLength(4)
    expect(
      allAttachments.every(
        (attachment) =>
          attachment.snapshotId === 'draft-target' &&
          attachment.id.startsWith('copied-'),
      ),
    ).toBe(true)
    expect(
      allAttachments.some((attachment) => attachment.id === 'att-grab-bar'),
    ).toBe(false)
  })

  it('marks edited and synchronized candidates before copy', () => {
    const { snapshots } = createSeedState()
    const source = snapshots[0]
    const base = structuredClone(snapshots[1])
    const draft = cloneItems(base.items)
    const edited = draft.find((item) => item.id === 'entry-door')!
    edited.notes = '仅在草稿中修改'

    const candidates = getCopyCandidates(source.items, draft, base.items)
    expect(
      candidates.find((candidate) => candidate.item.id === 'entry-door')?.state,
    ).toBe('modified')
    expect(
      candidates.find((candidate) => candidate.item.id === 'entry-approach')
        ?.state,
    ).toBe('available')
  })
})

describe('immutable snapshot creation', () => {
  it('deep-clones draft data and freezes the saved snapshot', async () => {
    const seed = createSeedState()
    const draftBefore = structuredClone(seed.draft)
    const snapshotsBefore = structuredClone(seed.snapshots)

    const result = await createSnapshotFromDraft({
      draft: seed.draft,
      snapshots: seed.snapshots,
      label: '测试封存',
      note: '验证快照不可变',
      now: '2026-12-02T03:00:00.000Z',
      cloneAttachments: fakeCloner(),
    })

    expect(seed.draft).toEqual(draftBefore)
    expect(seed.snapshots).toEqual(snapshotsBefore)
    expect(Object.isFrozen(result.snapshot)).toBe(true)
    expect(Object.isFrozen(result.snapshot.items)).toBe(true)
    expect(Object.isFrozen(result.snapshot.items[0])).toBe(true)
    expect(result.snapshot.version).toBe(3)

    const savedAttachment = result.snapshot.items
      .flatMap((item) => item.attachments)
      .find(Boolean)
    if (savedAttachment) {
      expect(savedAttachment.snapshotId).toBe(result.snapshot.id)
    }

    const sourceItem = seed.snapshots[1].items[0]
    const savedItem = result.snapshot.items[0]
    expect(sourceItem).not.toBe(savedItem)
    expect(savedItem.title).toBe(sourceItem.title)
    expect(savedItem.notes).toBe(sourceItem.notes)
    expect(savedItem.status).toBe(sourceItem.status)
    expect(savedItem.attachments).not.toBe(sourceItem.attachments)
  })
})
