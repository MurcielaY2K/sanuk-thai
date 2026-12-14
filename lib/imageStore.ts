import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Pictures (passport, vaccine cards, dog photos) as data URLs, keyed by id.
//
// On the web they go in IndexedDB: localStorage caps out around 5 MB, which a
// handful of document photos would blow through. If IndexedDB isn't available
// (some private windows) it falls back to localStorage, and a full disk is
// reported to the caller instead of being swallowed.
const DB = 'lifestats-images';
const STORE = 'img';
const NATIVE_PREFIX = '@life_img:';

let dbPromise: Promise<IDBDatabase | null> | null = null;
function openDb(): Promise<IDBDatabase | null> {
  if (Platform.OS !== 'web' || typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return dbPromise;
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(r.result as T);
    t.onerror = () => reject(t.error ?? new Error('storage error'));
    t.onabort = () => reject(t.error ?? new Error('storage full'));
  });
}

const FALLBACK_PREFIX = '@life_img_fallback:';

export async function putImage(key: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  try {
    if (db) { await tx(db, 'readwrite', s => s.put(dataUrl, key)); return; }
    await AsyncStorage.setItem((Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX) + key, dataUrl);
  } catch {
    throw new Error('Not enough storage space on this device for that picture.');
  }
}

export async function getImage(key: string): Promise<string | null> {
  const db = await openDb();
  try {
    if (db) return ((await tx(db, 'readonly', s => s.get(key))) as string | undefined) ?? null;
    return await AsyncStorage.getItem((Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX) + key);
  } catch { return null; }
}

export async function deleteImage(key: string): Promise<void> {
  const db = await openDb();
  try {
    if (db) await tx(db, 'readwrite', s => s.delete(key));
    else await AsyncStorage.removeItem((Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX) + key);
  } catch { /* already gone */ }
}

export async function imageKeys(): Promise<string[]> {
  const db = await openDb();
  try {
    if (db) return ((await tx(db, 'readonly', s => s.getAllKeys())) as IDBValidKey[]).map(String);
    const prefix = Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX;
    return (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length));
  } catch { return []; }
}

export async function allImages(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const db = await openDb();
  try {
    if (db) {
      const keys = (await tx(db, 'readonly', s => s.getAllKeys())) as IDBValidKey[];
      for (const k of keys) { const v = await getImage(String(k)); if (v) out[String(k)] = v; }
    } else {
      const prefix = Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX;
      const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(prefix));
      for (const k of keys) { const v = await AsyncStorage.getItem(k); if (v) out[k.slice(prefix.length)] = v; }
    }
  } catch { /* return what we have */ }
  return out;
}

export async function clearImages(): Promise<void> {
  const db = await openDb();
  try {
    if (db) await tx(db, 'readwrite', s => s.clear());
    const prefix = Platform.OS === 'web' ? FALLBACK_PREFIX : NATIVE_PREFIX;
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(prefix));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch { /* nothing to clear */ }
}
