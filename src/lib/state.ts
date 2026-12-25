// Snapshot storage for the Linux machine state (IndexedDB, not localStorage).
const DB = 'zlinux-state';
const STORE = 'kv';
const KEY = 'machine';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readState(): Promise<ArrayBuffer | null> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readonly');
      const r = t.objectStore(STORE).get(KEY);
      r.onsuccess = () => resolve((r.result as ArrayBuffer) ?? null);
      r.onerror = () => reject(r.error);
      t.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function writeState(buf: ArrayBuffer): Promise<boolean> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      t.objectStore(STORE).put(buf, KEY);
      t.oncomplete = () => {
        db.close();
        resolve(true);
      };
      t.onerror = () => reject(t.error);
    });
  } catch {
    return false;
  }
}

export async function clearState() {
  try {
    const db = await open();
    await new Promise((resolve) => {
      const t = db.transaction(STORE, 'readwrite');
      t.objectStore(STORE).delete(KEY);
      t.oncomplete = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    /* ignore */
  }
}
