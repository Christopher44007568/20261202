import type { LiveState, Snapshot } from '../src/types';
import type {
  BlobStorePort,
  SnapshotStorePort,
  StateStorePort,
} from '../src/core/ports';

export class MemorySnapshotStore implements SnapshotStorePort {
  private snapshots = new Map<string, Snapshot>();

  async list(): Promise<Snapshot[]> {
    return [...this.snapshots.values()].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
  }

  async get(id: string): Promise<Snapshot | undefined> {
    return this.snapshots.get(id);
  }

  async put(snapshot: Snapshot): Promise<void> {
    this.snapshots.set(snapshot.id, structuredClone(snapshot));
  }

  async delete(id: string): Promise<void> {
    this.snapshots.delete(id);
  }
}

export class MemoryBlobStore implements BlobStorePort {
  private blobs = new Map<string, Blob>();

  async has(blobId: string): Promise<boolean> {
    return this.blobs.has(blobId);
  }

  async get(blobId: string): Promise<Blob | undefined> {
    return this.blobs.get(blobId);
  }

  async put(blobId: string, blob: Blob): Promise<void> {
    this.blobs.set(blobId, blob);
  }

  async delete(blobId: string): Promise<void> {
    this.blobs.delete(blobId);
  }
}

export class MemoryStateStore implements StateStorePort {
  private value?: LiveState;

  async get(): Promise<LiveState | undefined> {
    return this.value ? structuredClone(this.value) : undefined;
  }

  async put(state: LiveState): Promise<void> {
    this.value = structuredClone(state);
  }
}

export async function makeBlob(text: string): Promise<Blob> {
  return new Blob([text], { type: 'text/plain' });
}
