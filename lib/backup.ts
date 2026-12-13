import { Platform, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageKeys } from '../constants/storageKeys';
import { sanitize } from '../store/lifeStore';
import { allImages, putImage, clearImages } from './imageStore';
import { dayKey } from './life';

// Your data lives only in this browser/device, so a backup file is the only
// safety net: it covers the dashboard AND the Thai progress.
const APP_ID = 'life-os';
const ALLOWED = new Set<string>(Object.values(StorageKeys));

export async function buildBackup(): Promise<string> {
  const keys = Object.values(StorageKeys);
  const pairs = await AsyncStorage.multiGet(keys);
  const data: Record<string, string> = {};
  for (const [k, v] of pairs) if (v !== null) data[k] = v;
  // Document and dog pictures live in their own store; they go in the file too.
  const images = await allImages();
  return JSON.stringify({ app: APP_ID, version: 2, exportedAt: new Date().toISOString(), data, images });
}

// Web: save a .json file. Native: open the share sheet.
export async function exportBackup(): Promise<void> {
  const json = await buildBackup();
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-backup-${dayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } else {
    await Share.share({ message: json, title: 'Life backup' });
  }
}

// Returns an error message, or null once the data is restored.
export async function restoreBackup(json: string): Promise<string | null> {
  let parsed: any;
  try { parsed = JSON.parse(json); } catch { return 'That isn’t a valid backup file.'; }
  if (!parsed || parsed.app !== APP_ID || typeof parsed.data !== 'object' || parsed.data === null) {
    return 'That file isn’t a backup from this app.';
  }
  const entries = Object.entries(parsed.data as Record<string, unknown>)
    .filter(([k, v]) => ALLOWED.has(k) && typeof v === 'string') as [string, string][];
  if (!entries.length) return 'The backup is empty.';
  // Check the dashboard part parses before overwriting anything.
  const life = entries.find(([k]) => k === StorageKeys.life);
  if (life) {
    try { sanitize(JSON.parse(life[1])); } catch { return 'The dashboard data in this backup is damaged.'; }
  }
  // Pictures: replace the current set with the backup's.
  const images = Object.entries((parsed.images ?? {}) as Record<string, unknown>)
    .filter(([k, v]) => typeof v === 'string' && v.startsWith('data:image/') && /^(doc|dog):[\w-]+$/.test(k)) as [string, string][];
  await AsyncStorage.multiSet(entries);
  try {
    await clearImages();
    for (const [k, v] of images) await putImage(k, v);
  } catch { return 'Restored, but some pictures did not fit on this device.'; }
  return null;
}

export function pickTextFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    let done = false;
    const end = (fn: () => void) => { if (!done) { done = true; input.remove(); fn(); } };
    input.addEventListener('cancel', () => end(() => resolve(null)));
    input.addEventListener('change', () => {
      const f = input.files?.[0];
      if (!f) return end(() => resolve(null));
      const r = new FileReader();
      r.onload = () => end(() => resolve(String(r.result ?? '')));
      r.onerror = () => end(() => reject(new Error('Could not read that file.')));
      r.readAsText(f);
    });
    document.body.appendChild(input);
    input.click();
  });
}
