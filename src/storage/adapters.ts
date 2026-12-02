import type { LiveState, Snapshot } from '../types';
import type {
  BlobStorePort,
  SnapshotStorePort,
  StateStorePort,
} from '../core/ports';
import {
  idbRequest,
  idbTransaction,
  STATE_KEY,
  STORE_BLOBS,
  STORE_SNAPSHOTS,
  STORE_STATE,
} from './idb';

export class IdbStateStore implements StateStorePort {
  async get(): Promise<LiveState | undefined> {
    return idbTransaction([STORE_STATE], 'readonly', (tx) =>
      idbRequest(tx.objectStore(STORE_STATE).get(STATE_KEY)),
    );
  }

  async put(state: LiveState): Promise<void> {
    await idbTransaction([STORE_STATE], 'readwrite', (tx) =>
      idbRequest(tx.objectStore(STORE_STATE).put(state, STATE_KEY)),
    );
  }
}

export class IdbSnapshotStore implements SnapshotStorePort {
  async list(): Promise<Snapshot[]> {
    const snapshots = await idbTransaction([STORE_SNAPSHOTS], 'readonly', (tx) =>
      idbRequest(tx.objectStore(STORE_SNAPSHOTS).getAll()),
    );
    return snapshots.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async get(id: string): Promise<Snapshot | undefined> {
    return idbTransaction([STORE_SNAPSHOTS], 'readonly', (tx) =>
      idbRequest(tx.objectStore(STORE_SNAPSHOTS).get(id)),
    );
  }

  async put(snapshot: Snapshot): Promise<void> {
    await idbTransaction([STORE_SNAPSHOTS], 'readwrite', (tx) =>
      idbRequest(tx.objectStore(STORE_SNAPSHOTS).put(snapshot)),
    );
  }

  async delete(id: string): Promise<void> {
    await idbTransaction([STORE_SNAPSHOTS], 'readwrite', (tx) =>
      idbRequest(tx.objectStore(STORE_SNAPSHOTS).delete(id)),
    );
  }
}

export class IdbBlobStore implements BlobStorePort {
  async has(blobId: string): Promise<boolean> {
    const count = await idbTransaction([STORE_BLOBS], 'readonly', (tx) =>
      idbRequest(
        tx.objectStore(STORE_BLOBS).count(blobId),
      ),
    );
    return count > 0;
  }

  async get(blobId: string): Promise<Blob | undefined> {
    return idbTransaction([STORE_BLOBS], 'readonly', (tx) =>
      idbRequest(tx.objectStore(STORE_BLOBS).get(blobId)),
    );
  }

  async put(blobId: string, blob: Blob): Promise<void> {
    await idbTransaction([STORE_BLOBS], 'readwrite', (tx) =>
      idbRequest(tx.objectStore(STORE_BLOBS).put(blob, blobId)),
    );
  }

  async delete(blobId: string): Promise<void> {
    await idbTransaction([STORE_BLOBS], 'readwrite', (tx) =>
      idbRequest(tx.objectStore(STORE_BLOBS).delete(blobId)),
    );
  }
}
