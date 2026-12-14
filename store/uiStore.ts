import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageKeys } from '../constants/storageKeys';

// Which dropdown sections are open (remembered), and which day the logging
// sections are showing (shared, so changing it once changes every section).
interface UiStore {
  open: Record<string, boolean>;
  back: number;                      // 0 = today, 1 = yesterday …
  isLoaded: boolean;
  load: () => Promise<void>;
  isOpen: (id: string, dflt: boolean) => boolean;
  setOpen: (id: string, open: boolean) => void;
  setBack: (n: number) => void;
}

export const useUiStore = create<UiStore>((set, get) => ({
  open: {},
  back: 0,
  isLoaded: false,
  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(StorageKeys.lifeUi);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      const open: Record<string, boolean> = {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) if (typeof v === 'boolean' && k.length < 60) open[k] = v;
      }
      set({ open, isLoaded: true });
    } catch { set({ isLoaded: true }); }
  },
  isOpen: (id, dflt) => get().open[id] ?? dflt,
  setOpen: (id, open) => {
    const next = { ...get().open, [id]: open };
    set({ open: next });
    AsyncStorage.setItem(StorageKeys.lifeUi, JSON.stringify(next)).catch(() => {});
  },
  setBack: (n) => set({ back: Math.max(0, Math.min(365, Math.round(n))) }),
}));
