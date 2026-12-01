import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { AttachmentRef } from '../types'
import {
  cloneAttachmentsToSnapshot,
  getEvidenceBlob,
  putEvidenceBlob,
} from './storage'

function localAttachment(id: string): AttachmentRef {
  return {
    id,
    name: `${id}.png`,
    mime: 'image/png',
    size: 12,
    createdAt: '2026-12-02T03:00:00.000Z',
    snapshotId: 'source-snapshot',
    source: 'upload',
  }
}

describe('IndexedDB attachment cloning', () => {
  it('writes a new readable blob and leaves the source blob untouched', async () => {
    const source = localAttachment('source-evidence')
    const sourceBlob = new Blob(['source-bytes'], { type: 'image/png' })
    await putEvidenceBlob(source.id, sourceBlob)

    const result = await cloneAttachmentsToSnapshot(
      [source],
      'target-snapshot',
    )

    expect(result.missingCount).toBe(0)
    expect(result.attachments).toHaveLength(1)
    expect(result.attachments[0].id).not.toBe(source.id)
    expect(result.attachments[0].snapshotId).toBe('target-snapshot')
    expect(await getEvidenceBlob(result.attachments[0].id)).not.toBeNull()
    expect(await getEvidenceBlob(source.id)).not.toBeNull()
  })

  it('never emits a reference when the source file cannot be read', async () => {
    const missing = localAttachment('missing-evidence')
    const result = await cloneAttachmentsToSnapshot(
      [missing],
      'target-snapshot',
    )

    expect(result.missingCount).toBe(1)
    expect(result.attachments).toEqual([])
  })
})
