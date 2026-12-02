import type {
  AnnotationRecord,
  BackupFile,
  ImageRecord,
} from './types';

const DB_NAME = 'offline-image-annotator';
const DB_VERSION = 1;
const IMAGE_STORE = 'images';
const ANNOTATION_STORE = 'annotations';
const SETTING_STORE = 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE)) {
        db.createObjectStore(IMAGE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(ANNOTATION_STORE)) {
        const annotations = db.createObjectStore(ANNOTATION_STORE, {
          keyPath: 'id',
        });
        annotations.createIndex('imageId', 'imageId', { unique: false });
      }
      if (!db.objectStoreNames.contains(SETTING_STORE)) {
        db.createObjectStore(SETTING_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('无法打开本地数据库'));
  });

  return dbPromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('本地事务已取消'));
  });
}

export function makeId(prefix: 'img' | 'ann'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `${prefix}_${hex}`;
}

export async function listImages(): Promise<ImageRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(IMAGE_STORE, 'readonly');
  const records = await requestResult(
    tx.objectStore(IMAGE_STORE).getAll() as IDBRequest<ImageRecord[]>,
  );
  await transactionDone(tx);
  return records.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getImage(id: string): Promise<ImageRecord | undefined> {
  const db = await openDatabase();
  const tx = db.transaction(IMAGE_STORE, 'readonly');
  const record = await requestResult(
    tx.objectStore(IMAGE_STORE).get(id) as IDBRequest<ImageRecord | undefined>,
  );
  await transactionDone(tx);
  return record;
}

export async function saveImage(image: ImageRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(IMAGE_STORE, 'readwrite');
  tx.objectStore(IMAGE_STORE).put(image);
  await transactionDone(tx);
}

export async function touchImage(id: string): Promise<void> {
  const image = await getImage(id);
  if (!image) return;
  await saveImage({ ...image, lastOpenedAt: Date.now() });
}

export async function listAnnotations(
  imageId: string,
): Promise<AnnotationRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(ANNOTATION_STORE, 'readonly');
  const index = tx.objectStore(ANNOTATION_STORE).index('imageId');
  const records = await requestResult(
    index.getAll(imageId) as IDBRequest<AnnotationRecord[]>,
  );
  await transactionDone(tx);
  return records.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listAllAnnotations(): Promise<AnnotationRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(ANNOTATION_STORE, 'readonly');
  const records = await requestResult(
    tx.objectStore(ANNOTATION_STORE).getAll() as IDBRequest<
      AnnotationRecord[]
    >,
  );
  await transactionDone(tx);
  return records;
}

export async function saveAnnotation(
  annotation: AnnotationRecord,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(ANNOTATION_STORE, 'readwrite');
  tx.objectStore(ANNOTATION_STORE).put(annotation);
  await transactionDone(tx);
}

export async function deleteAnnotation(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(ANNOTATION_STORE, 'readwrite');
  tx.objectStore(ANNOTATION_STORE).delete(id);
  await transactionDone(tx);
}

export async function deleteImage(imageId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([IMAGE_STORE, ANNOTATION_STORE], 'readwrite');
  tx.objectStore(IMAGE_STORE).delete(imageId);

  const index = tx.objectStore(ANNOTATION_STORE).index('imageId');
  const cursorRequest = index.openKeyCursor(IDBKeyRange.only(imageId));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) return;
    tx.objectStore(ANNOTATION_STORE).delete(cursor.primaryKey);
    cursor.continue();
  };
  await transactionDone(tx);
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  const tx = db.transaction(SETTING_STORE, 'readonly');
  const record = await requestResult(
    tx.objectStore(SETTING_STORE).get(key) as IDBRequest<
      { key: string; value: T } | undefined
    >,
  );
  await transactionDone(tx);
  return record?.value;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(SETTING_STORE, 'readwrite');
  tx.objectStore(SETTING_STORE).put({ key, value });
  await transactionDone(tx);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime });
}

export async function createBackup(): Promise<BackupFile> {
  const [images, annotations] = await Promise.all([
    listImages(),
    listAllAnnotations(),
  ]);
  const serialized = await Promise.all(
    images.map(async ({ blob, ...image }) => ({
      ...image,
      blobBase64: await blobToBase64(blob),
    })),
  );
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    images: serialized,
    annotations,
  };
}

export async function importBackup(
  backup: BackupFile,
): Promise<{ images: number; annotations: number }> {
  if (!backup || backup.version !== 1) {
    throw new Error('备份文件格式不受支持');
  }
  const db = await openDatabase();
  const tx = db.transaction([IMAGE_STORE, ANNOTATION_STORE], 'readwrite');
  const imageStore = tx.objectStore(IMAGE_STORE);
  const annotationStore = tx.objectStore(ANNOTATION_STORE);

  for (const item of backup.images ?? []) {
    const { blobBase64, ...metadata } = item;
    imageStore.put({
      ...metadata,
      blob: base64ToBlob(blobBase64, metadata.mime),
    });
  }
  for (const annotation of backup.annotations ?? []) {
    annotationStore.put(annotation);
  }
  await transactionDone(tx);
  return {
    images: backup.images?.length ?? 0,
    annotations: backup.annotations?.length ?? 0,
  };
}
