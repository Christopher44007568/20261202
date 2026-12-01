import type { WorkspaceState } from './types';
import { createWorkspace } from './workspace';

const DB_NAME = 'offline-evidence-collector';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_BLOBS = 'blobs';
const WORKSPACE_KEY = 'workspace';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
      if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function tx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(storeName, mode);
        const request = fn(transaction.objectStore(storeName));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

export async function loadWorkspace(): Promise<WorkspaceState> {
  const stored = await tx<WorkspaceState | undefined>(STORE_KV, 'readonly', (store) =>
    store.get(WORKSPACE_KEY),
  );
  return stored ?? createWorkspace();
}

export async function saveWorkspace(state: WorkspaceState): Promise<void> {
  await tx(STORE_KV, 'readwrite', (store) => store.put(state, WORKSPACE_KEY));
}

export async function putBlob(id: string, bytes: Uint8Array): Promise<void> {
  await tx(STORE_BLOBS, 'readwrite', (store) => store.put(bytes, id));
}

export async function getBlob(id: string): Promise<Uint8Array | undefined> {
  return tx<Uint8Array | undefined>(STORE_BLOBS, 'readonly', (store) => store.get(id));
}

export async function getAllBlobIds(): Promise<string[]> {
  return tx<IDBValidKey[]>(STORE_BLOBS, 'readonly', (store) => store.getAllKeys()).then((keys) =>
    keys.map(String),
  );
}

export async function getAllBlobs(): Promise<Map<string, Uint8Array>> {
  const ids = await getAllBlobIds();
  const result = new Map<string, Uint8Array>();
  for (const id of ids) {
    const blob = await getBlob(id);
    if (blob) result.set(id, blob);
  }
  return result;
}

export async function deleteBlob(id: string): Promise<void> {
  await tx(STORE_BLOBS, 'readwrite', (store) => store.delete(id));
}
