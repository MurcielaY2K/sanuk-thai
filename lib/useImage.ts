import { useEffect, useState } from 'react';
import { getImage } from './imageStore';
import { useLifeStore } from '../store/lifeStore';

// Reads a stored picture (async) and re-reads it when it changes.
export function useStoredImage(key: string | null, enabled = true): string | null {
  const rev = useLifeStore(s => (key ? s.imgRev[key] ?? 0 : 0));
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!key || !enabled) { setUri(null); return; }
    getImage(key).then(v => { if (alive) setUri(v); });
    return () => { alive = false; };
  }, [key, enabled, rev]);
  return uri;
}
