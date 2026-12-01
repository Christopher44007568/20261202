import type { FieldConflict, FieldState } from './merge.js';
import type { FieldName, SampleRecord, Session } from './model.js';

/** 一条草稿记录：元数据 + 各字段状态 + 未解决冲突 */
export interface DraftRow {
  record: SampleRecord;
  fields: Partial<Record<FieldName, FieldState>>;
  conflicts: FieldConflict[];
  dirty: boolean;
}

const DB_NAME = 'offline-sample-log';
const DB_VERSION = 1;

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'record.id' });
      if (!db.objectStoreNames.contains('committed')) db.createObjectStore('committed', { keyPath: 'record.id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    tx.onerror = () => reject(tx.error);
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAll(db: IDBDatabase, store: string): Promise<unknown[]> {
  const tx = db.transaction(store, 'readonly');
  const rows = await reqToPromise(tx.objectStore(store).getAll());
  await txDone(tx);
  return rows;
}

export async function putRow(db: IDBDatabase, store: string, row: unknown): Promise<void> {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(row);
  await txDone(tx);
}

export async function deleteRow(db: IDBDatabase, store: string, key: string): Promise<void> {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await txDone(tx);
}

/**
 * 整批原子提交：同一事务内写入全部记录并清除对应草稿。
 * 任一步失败 → 事务回滚，committed 中不会留下半批数据。
 */
export async function commitBatch(
  db: IDBDatabase,
  session: Session,
  rows: DraftRow[],
): Promise<void> {
  if (rows.length === 0) throw new Error('空批次不能提交');
  const tx = db.transaction(['sessions', 'drafts', 'committed'], 'readwrite');
  try {
    tx.objectStore('sessions').put({ ...session, status: 'committed' });
    for (const row of rows) {
      tx.objectStore('committed').put({ ...row, dirty: false });
      tx.objectStore('drafts').delete(row.record.id);
    }
    await txDone(tx);
  } catch (err) {
    try {
      tx.abort();
    } catch {
      /* 已中止 */
    }
    throw err;
  }
}
