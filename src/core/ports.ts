import type { LiveState, Snapshot } from '../types';

export interface StateStorePort {
  get(): Promise<LiveState | undefined>;
  put(state: LiveState): Promise<void>;
}

export interface SnapshotStorePort {
  list(): Promise<Snapshot[]>;
  get(id: string): Promise<Snapshot | undefined>;
  put(snapshot: Snapshot): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface BlobStorePort {
  has(blobId: string): Promise<boolean>;
  get(blobId: string): Promise<Blob | undefined>;
  put(blobId: string, blob: Blob): Promise<void>;
  delete(blobId: string): Promise<void>;
}

export class SnapshotError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'invalid-input'
      | 'duplicate-name'
      | 'not-found'
      | 'same-snapshot',
  ) {
    super(message);
    this.name = 'SnapshotError';
  }
}
