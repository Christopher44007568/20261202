import type { ID, MetaRecord, PendingChange, StoreName } from '@/types'
import { toRaw } from 'vue'

function deepUnwrap<T>(value: T): T {
  return JSON.parse(JSON.stringify(toRaw(value))) as T
}

const DB_NAME = 'inspection-offline-db'
const DB_VERSION = 1

export const STORES: readonly StoreName[] = [
  'devices',
  'steps',
  'notes',
  'syncQueue',
  'meta',
] as const

let dbPromise: Promise<IDBDatabase> | null = null

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise
  }
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name)
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('IndexedDB 升级被其他标签页阻塞'))
  })
  return dbPromise
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function idbGet<T>(store: StoreName, key: ID): Promise<T | undefined> {
  const db = await openDatabase()
  return requestToPromise(
    db.transaction(store, 'readonly').objectStore(store).get(key),
  ) as Promise<T | undefined>
}

export async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDatabase()
  return requestToPromise(
    db.transaction(store, 'readonly').objectStore(store).getAll(),
  ) as Promise<T[]>
}

export async function idbPut(store: StoreName, key: ID, value: unknown): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(store, 'readwrite')
  tx.objectStore(store).put(value, key)
  await transactionDone(tx)
}

export async function idbDelete(store: StoreName, key: ID): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(store, 'readwrite')
  tx.objectStore(store).delete(key)
  await transactionDone(tx)
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务已中止'))
  })
}

/**
 * 将一批变更写入同一个 readwrite 事务：
 * 要么全部持久化，要么整体回滚，保证设备/步骤/异常与同步队列状态一致。
 */
export async function idbCommitBatch(changes: PendingChange[]): Promise<void> {
  if (changes.length === 0) {
    return
  }
  const db = await openDatabase()
  const stores = [...new Set(changes.map((change) => change.store))]
  const tx = db.transaction(stores, 'readwrite')
  for (const change of changes) {
    const objectStore = tx.objectStore(change.store)
    if (change.deleted) {
      objectStore.delete(change.key)
    } else {
      objectStore.put(deepUnwrap(change.data), change.key)
    }
  }
  await transactionDone(tx)
}

export async function idbSetMeta<T>(key: string, value: T): Promise<void> {
  const record: MetaRecord = { key, value }
  await idbPut('meta', key, record)
}

export async function idbGetMeta<T>(key: string): Promise<T | undefined> {
  const record = await idbGet<MetaRecord>('meta', key)
  return record ? (record.value as T) : undefined
}

export async function idbClearAll(): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction([...STORES], 'readwrite')
  for (const name of STORES) {
    tx.objectStore(name).clear()
  }
  await transactionDone(tx)
}

export function resetDatabaseForTest(): void {
  dbPromise = null
}
