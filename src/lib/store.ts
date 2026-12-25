export type ZFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  updated: number;
  blob: Blob;
};

const DB = 'zlinux';
const STORE = 'files';
const SETTINGS = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('name', 'name');
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export async function listFiles(): Promise<ZFile[]> {
  const all = await tx<ZFile[]>(STORE, 'readonly', (s) => s.getAll() as IDBRequest<ZFile[]>);
  return all.sort((a, b) => b.updated - a.updated);
}

export async function saveFile(name: string, blob: Blob, id: string = crypto.randomUUID()): Promise<ZFile> {
  const file: ZFile = { id, name, type: blob.type || 'application/octet-stream', size: blob.size, updated: Date.now(), blob };
  await tx(STORE, 'readwrite', (s) => s.put(file) as IDBRequest<IDBValidKey>);
  return file;
}

export async function getFile(id: string): Promise<ZFile | undefined> {
  return tx<ZFile | undefined>(STORE, 'readonly', (s) => s.get(id) as IDBRequest<ZFile | undefined>);
}

export async function deleteFile(id: string) {
  await tx(STORE, 'readwrite', (s) => s.delete(id) as IDBRequest<undefined>);
}

export async function renameFile(id: string, name: string) {
  const f = await getFile(id);
  if (!f) return;
  await saveFile(name, f.blob, id);
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function formatSize(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export async function storageInfo() {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}
