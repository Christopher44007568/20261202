import { createSeedState } from '../data/seed'
import type { AttachmentRef, PersistedState, Snapshot } from '../types'
import { createId, freezeSnapshot } from './snapshots'

const STATE_KEY = 'fieldnote-audit-state-v1'
const DB_NAME = 'fieldnote-evidence'
const STORE_NAME = 'files'

let databasePromise: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'))
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  return databasePromise
}

export async function putEvidenceBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(blob, id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}

export async function getEvidenceBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDatabase()
    return await new Promise<Blob | null>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const request = transaction.objectStore(STORE_NAME).get(id)
      request.onsuccess = () =>
        resolve(request.result instanceof Blob ? request.result : null)
      request.onerror = () => reject(request.error)
    })
  } catch {
    return null
  }
}

async function loadSourceBlob(attachment: AttachmentRef): Promise<Blob | null> {
  if (attachment.source === 'seed' && attachment.assetPath) {
    try {
      const response = await fetch(attachment.assetPath)
      if (response.ok) return await response.blob()
    } catch {
      return null
    }
  }
  return getEvidenceBlob(attachment.id)
}

export async function cloneAttachmentsToSnapshot(
  attachments: AttachmentRef[],
  targetSnapshotId: string,
): Promise<{ attachments: AttachmentRef[]; missingCount: number }> {
  const cloned: AttachmentRef[] = []
  let missingCount = 0

  for (const attachment of attachments) {
    const blob = await loadSourceBlob(attachment)
    if (!blob) {
      missingCount += 1
      continue
    }

    const next: AttachmentRef = {
      ...attachment,
      id: createId('evidence'),
      snapshotId: targetSnapshotId,
      source: 'upload',
      assetPath: undefined,
      size: blob.size || attachment.size,
      createdAt: new Date().toISOString(),
    }
    try {
      await putEvidenceBlob(next.id, blob)
      cloned.push(next)
    } catch {
      missingCount += 1
    }
  }

  return { attachments: cloned, missingCount }
}

export async function readAttachmentBlob(
  attachment: AttachmentRef,
): Promise<Blob | null> {
  return loadSourceBlob(attachment)
}

function hydrateSnapshots(snapshots: Snapshot[]): Snapshot[] {
  return snapshots.map((snapshot) =>
    freezeSnapshot({
      ...snapshot,
      items: snapshot.items.map((item) => ({
        ...item,
        attachments: item.attachments.map((attachment) => ({ ...attachment })),
      })),
    }),
  )
}

export function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState
      if (
        Array.isArray(parsed.snapshots) &&
        parsed.draft &&
        Array.isArray(parsed.draft.items)
      ) {
        return {
          snapshots: hydrateSnapshots(parsed.snapshots),
          draft: parsed.draft,
        }
      }
    }
  } catch {
    // A malformed local draft should not block the offline workspace.
  }

  const seed = createSeedState()
  const hydrated = {
    snapshots: hydrateSnapshots(seed.snapshots),
    draft: seed.draft,
  }
  saveState(hydrated)
  return hydrated
}

export function saveState(state: PersistedState): void {
  try {
    localStorage.setItem(
      STATE_KEY,
      JSON.stringify({
        snapshots: state.snapshots,
        draft: state.draft,
      }),
    )
  } catch {
    // The UI reports storage failures separately for uploads.
  }
}

export function clearSavedState(): void {
  localStorage.removeItem(STATE_KEY)
}
