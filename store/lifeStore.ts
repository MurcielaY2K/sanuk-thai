import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageKeys } from '../constants/storageKeys';
import {
  LifeState, emptyState, DEFAULT_TARGETS, Targets, HealthDay, MoneyEntry, MoneyKind,
  Dog, DogLog, DogLogKind, Reminder, Domain, dayKey, isValidDay, nextDue, uid, daysBetween,
} from '../lib/life';

// All personal data lives here, on this device. Nothing in this store is ever
// sent to a server.

type Awardable = Exclude<Domain, 'language'>;

interface LifeStore extends LifeState {
  portrait: string | null;
  isLoaded: boolean;

  load: () => Promise<void>;
  replaceAll: (s: LifeState) => void;
  setName: (name: string) => void;
  setTargets: (t: Partial<Targets>) => void;
  setPortrait: (dataUrl: string | null) => void;

  logHealth: (day: string, patch: Partial<HealthDay>) => void;
  addHealth: (day: string, field: 'workoutMin' | 'water', delta: number) => void;

  addMoney: (e: { kind: MoneyKind; amount: number; category: string; note: string; day?: string }) => string | null;
  updateMoney: (id: string, p: { amount: number; category: string; note: string; day: string }) => string | null;
  deleteMoney: (id: string) => void;
  setNoSpend: (day: string, on: boolean) => void;

  addDog: (d: { name: string; breed: string; birthday: string | null; emoji: string; notes: string }) => string | null;
  updateDog: (id: string, d: { name: string; breed: string; birthday: string | null; emoji: string; notes: string }) => string | null;
  deleteDog: (id: string) => void;
  logDog: (dogIds: string[], kind: DogLogKind, extra?: { minutes?: number; value?: number; note?: string }, day?: string) => void;
  deleteDogLog: (id: string) => void;
  addReminder: (r: { dogId: string; title: string; due: string; everyDays: number | null }) => string | null;
  updateReminder: (id: string, r: { title: string; due: string; everyDays: number | null }) => string | null;
  completeReminder: (id: string) => void;
  deleteReminder: (id: string) => void;

  addThaiXp: (delta: number) => void;
}

// Everything except the in-memory flags and the (separately stored) portrait.
function snapshot(s: LifeStore): LifeState {
  return {
    version: 1, name: s.name, createdDay: s.createdDay, targets: s.targets, health: s.health,
    money: s.money, noSpend: s.noSpend, dogs: s.dogs, dogLogs: s.dogLogs, reminders: s.reminders,
    thaiXp: s.thaiXp, xp: s.xp, awarded: s.awarded,
  };
}

let writeChain: Promise<void> = Promise.resolve();
function persist(s: LifeStore) {
  const json = JSON.stringify(snapshot(s));
  // Serialised so two quick taps can't land out of order.
  writeChain = writeChain.then(() => AsyncStorage.setItem(StorageKeys.life, json)).catch(() => {});
}

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

// Stored data may be stale, hand-edited or restored from an older backup:
// coerce it into a valid LifeState instead of trusting it.
export function sanitize(raw: unknown): LifeState {
  const base = emptyState();
  if (!isObj(raw)) return base;
  const out: LifeState = { ...base };
  out.name = typeof raw.name === 'string' ? raw.name.slice(0, 40) : '';
  out.createdDay = typeof raw.createdDay === 'string' && isValidDay(raw.createdDay) ? raw.createdDay : base.createdDay;

  const t = isObj(raw.targets) ? raw.targets : {};
  out.targets = {
    thaiXpPerDay: Math.max(1, num(t.thaiXpPerDay, DEFAULT_TARGETS.thaiXpPerDay)),
    wordGoal: Math.max(0, num(t.wordGoal, DEFAULT_TARGETS.wordGoal)),
    sleepHours: Math.max(1, num(t.sleepHours, DEFAULT_TARGETS.sleepHours)),
    workoutMinPerWeek: Math.max(1, num(t.workoutMinPerWeek, DEFAULT_TARGETS.workoutMinPerWeek)),
    waterGlasses: Math.max(1, num(t.waterGlasses, DEFAULT_TARGETS.waterGlasses)),
    weightGoalKg: numOrNull(t.weightGoalKg),
    monthlyBudget: numOrNull(t.monthlyBudget),
    savingsGoal: numOrNull(t.savingsGoal),
    savingsStart: num(t.savingsStart, 0),
    dogWalksPerDay: Math.max(1, num(t.dogWalksPerDay, DEFAULT_TARGETS.dogWalksPerDay)),
    dogMealsPerDay: Math.max(1, num(t.dogMealsPerDay, DEFAULT_TARGETS.dogMealsPerDay)),
  };

  if (isObj(raw.health)) {
    for (const [day, h] of Object.entries(raw.health)) {
      if (!isValidDay(day) || !isObj(h)) continue;
      const d: HealthDay = {};
      if (typeof h.sleepH === 'number' && h.sleepH >= 0 && h.sleepH <= 24) d.sleepH = h.sleepH;
      if (typeof h.workoutMin === 'number' && h.workoutMin >= 0 && h.workoutMin <= 1440) d.workoutMin = h.workoutMin;
      if (typeof h.water === 'number' && h.water >= 0 && h.water <= 100) d.water = h.water;
      if (typeof h.weightKg === 'number' && h.weightKg > 0 && h.weightKg < 700) d.weightKg = h.weightKg;
      if (typeof h.mood === 'number' && h.mood >= 1 && h.mood <= 5) d.mood = Math.round(h.mood);
      out.health[day] = d;
    }
  }
  if (Array.isArray(raw.money)) {
    out.money = raw.money.filter((e: any) =>
      isObj(e) && typeof e.id === 'string' && isValidDay(e.day) && Number.isFinite(e.amount)
      && (e.kind === 'expense' || e.kind === 'income' || e.kind === 'saving')
      && (e.kind === 'saving' ? e.amount !== 0 : e.amount > 0),
    ).map((e: any) => ({ id: e.id, day: e.day, kind: e.kind, amount: e.amount, category: String(e.category ?? '').slice(0, 30), note: String(e.note ?? '').slice(0, 120) }));
  }
  if (isObj(raw.noSpend)) for (const d of Object.keys(raw.noSpend)) if (isValidDay(d)) out.noSpend[d] = true;
  if (Array.isArray(raw.dogs)) {
    out.dogs = raw.dogs.filter((d: any) => isObj(d) && typeof d.id === 'string' && typeof d.name === 'string' && d.name.trim())
      .map((d: any) => ({ id: d.id, name: d.name.slice(0, 30), breed: String(d.breed ?? '').slice(0, 40), birthday: typeof d.birthday === 'string' && isValidDay(d.birthday) ? d.birthday : null, emoji: String(d.emoji || '🐕').slice(0, 8), notes: String(d.notes ?? '').slice(0, 300) }));
  }
  const dogIds = new Set(out.dogs.map(d => d.id));
  const kinds = ['walk', 'feed', 'meds', 'vet', 'groom', 'weigh'];
  if (Array.isArray(raw.dogLogs)) {
    out.dogLogs = raw.dogLogs.filter((l: any) => isObj(l) && typeof l.id === 'string' && dogIds.has(l.dogId) && isValidDay(l.day) && kinds.includes(l.kind))
      .map((l: any) => ({ id: l.id, dogId: l.dogId, day: l.day, ts: num(l.ts, 0), kind: l.kind, minutes: Number.isFinite(l.minutes) ? l.minutes : undefined, value: Number.isFinite(l.value) ? l.value : undefined, note: l.note ? String(l.note).slice(0, 120) : undefined }));
  }
  if (Array.isArray(raw.reminders)) {
    out.reminders = raw.reminders.filter((r: any) => isObj(r) && typeof r.id === 'string' && dogIds.has(r.dogId) && isValidDay(r.due) && typeof r.title === 'string')
      .map((r: any) => ({ id: r.id, dogId: r.dogId, title: r.title.slice(0, 60), due: r.due, everyDays: Number.isFinite(r.everyDays) && r.everyDays > 0 ? Math.round(r.everyDays) : null }));
  }
  if (isObj(raw.thaiXp)) for (const [d, v] of Object.entries(raw.thaiXp)) if (isValidDay(d) && typeof v === 'number' && v >= 0) out.thaiXp[d] = v;
  if (isObj(raw.xp)) out.xp = { health: Math.max(0, num(raw.xp.health, 0)), money: Math.max(0, num(raw.xp.money, 0)), dogs: Math.max(0, num(raw.xp.dogs, 0)) };
  if (isObj(raw.awarded)) for (const k of Object.keys(raw.awarded)) out.awarded[k] = true;
  return out;
}

const clampNum = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const useLifeStore = create<LifeStore>((set, get) => {
  // Apply a change, persist it, and optionally grant one-time XP.
  const commit = (patch: Partial<LifeState>, award?: { domain: Awardable; key: string; amount: number }) => {
    set(prev => {
      const next: Partial<LifeState> = { ...patch };
      if (award && !prev.awarded[award.key]) {
        next.xp = { ...prev.xp, [award.domain]: prev.xp[award.domain] + award.amount };
        next.awarded = { ...prev.awarded, [award.key]: true };
      }
      return next as Partial<LifeStore>;
    });
    persist(get());
  };

  return {
    ...emptyState(),
    portrait: null,
    isLoaded: false,

    load: async () => {
      try {
        const [raw, portrait] = await Promise.all([
          AsyncStorage.getItem(StorageKeys.life),
          AsyncStorage.getItem(StorageKeys.lifePortrait),
        ]);
        const state = raw ? sanitize(JSON.parse(raw)) : emptyState();
        set({ ...state, portrait: portrait || null, isLoaded: true });
        if (!raw) persist(get());          // pin the start date of a brand-new tracker
      } catch {
        set({ ...emptyState(), isLoaded: true });
      }
    },

    replaceAll: (s) => { set({ ...sanitize(s) }); persist(get()); },
    setName: (name) => commit({ name: name.trim().slice(0, 40) }),
    setTargets: (t) => commit({ targets: { ...get().targets, ...t } }),
    setPortrait: (dataUrl) => {
      set({ portrait: dataUrl });
      (dataUrl
        ? AsyncStorage.setItem(StorageKeys.lifePortrait, dataUrl)
        : AsyncStorage.removeItem(StorageKeys.lifePortrait)
      ).catch(() => {});
    },

    logHealth: (day, patch) => {
      if (!isValidDay(day)) return;
      const cur = get().health[day] ?? {};
      const merged: HealthDay = { ...cur };
      // undefined clears a field; numbers are range-checked
      for (const [k, v] of Object.entries(patch) as [keyof HealthDay, number | undefined][]) {
        if (v === undefined || !Number.isFinite(v)) { delete merged[k]; continue; }
        merged[k] = k === 'sleepH' ? clampNum(v, 0, 24)
          : k === 'workoutMin' ? clampNum(v, 0, 1440)
          : k === 'water' ? clampNum(Math.round(v), 0, 100)
          : k === 'weightKg' ? clampNum(v, 1, 700)
          : clampNum(Math.round(v), 1, 5);
      }
      const keys = Object.keys(patch) as (keyof HealthDay)[];
      const firstField = keys.find(k => patch[k] !== undefined && cur[k] === undefined);
      // Fixing up an older day is always allowed, but only today and yesterday earn XP.
      const age = daysBetween(day, dayKey());
      commit({ health: { ...get().health, [day]: merged } },
        firstField && age >= 0 && age <= 1 ? { domain: 'health', key: `h:${firstField}:${day}`, amount: 10 } : undefined);
    },

    addHealth: (day, field, delta) => {
      const cur = get().health[day]?.[field] ?? 0;
      get().logHealth(day, { [field]: Math.max(0, cur + delta) });
    },

    addMoney: ({ kind, amount, category, note, day }) => {
      const d = day ?? dayKey();
      if (!isValidDay(d)) return 'That date isn’t valid.';
      if (!Number.isFinite(amount) || amount === 0) return 'Enter an amount.';
      if (kind !== 'saving' && amount < 0) return 'Amount must be positive.';
      if (Math.abs(amount) > 1e9) return 'That amount is too large.';
      const entry: MoneyEntry = { id: uid(), day: d, kind, amount, category, note: note.trim().slice(0, 120) };
      // Keyed by day + position, not entry id, so delete-and-re-add can't farm XP.
      const n = get().money.filter(e => e.day === d).length;
      commit({ money: [...get().money, entry] },
        n < 5 ? { domain: 'money', key: `m:${d}:${n}`, amount: kind === 'saving' && amount > 0 ? 8 : 3 } : undefined);
      return null;
    },
    updateMoney: (id, p) => {
      const cur = get().money.find(e => e.id === id);
      if (!cur) return 'That entry no longer exists.';
      if (!isValidDay(p.day)) return 'Date must look like 2026-12-31.';
      if (!Number.isFinite(p.amount) || p.amount === 0) return 'Enter an amount.';
      if (cur.kind !== 'saving' && p.amount < 0) return 'Amount must be positive.';
      if (Math.abs(p.amount) > 1e9) return 'That amount is too large.';
      commit({ money: get().money.map(e => (e.id === id ? { ...e, amount: p.amount, category: p.category, note: p.note.trim().slice(0, 120), day: p.day } : e)) });
      return null;
    },
    deleteMoney: (id) => commit({ money: get().money.filter(e => e.id !== id) }),
    setNoSpend: (day, on) => {
      const ns = { ...get().noSpend };
      if (on) ns[day] = true; else delete ns[day];
      commit({ noSpend: ns }, on ? { domain: 'money', key: `ns:${day}`, amount: 5 } : undefined);
    },

    addDog: ({ name, breed, birthday, emoji, notes }) => {
      if (!name.trim()) return 'Give your dog a name.';
      if (birthday && !isValidDay(birthday)) return 'Birthday must look like 2021-04-17.';
      const dog: Dog = { id: uid(), name: name.trim().slice(0, 30), breed: breed.trim().slice(0, 40), birthday, emoji, notes: notes.trim().slice(0, 300) };
      commit({ dogs: [...get().dogs, dog] });
      return null;
    },
    updateDog: (id, d) => {
      if (!d.name.trim()) return 'Give your dog a name.';
      if (d.birthday && !isValidDay(d.birthday)) return 'Birthday must look like 2021-04-17.';
      commit({ dogs: get().dogs.map(x => (x.id === id ? { ...x, name: d.name.trim().slice(0, 30), breed: d.breed.trim().slice(0, 40), birthday: d.birthday, emoji: d.emoji, notes: d.notes.trim().slice(0, 300) } : x)) });
      return null;
    },
    deleteDog: (id) => commit({
      dogs: get().dogs.filter(d => d.id !== id),
      dogLogs: get().dogLogs.filter(l => l.dogId !== id),
      reminders: get().reminders.filter(r => r.dogId !== id),
    }),

    logDog: (dogIds, kind, extra, onDay) => {
      const now = Date.now();
      const day = onDay && isValidDay(onDay) ? onDay : dayKey();
      const valid = dogIds.filter(id => get().dogs.some(d => d.id === id));
      if (!valid.length) return;
      const logs: DogLog[] = valid.map(dogId => ({ id: uid(), dogId, day, ts: now, kind, ...extra }));
      // XP: per dog-log, capped so a mis-tap spree can't farm levels
      // Keyed by day + kind + position (see addMoney), and capped per day.
      const todayAll = get().dogLogs.filter(l => l.day === day).length;
      const sameKind = get().dogLogs.filter(l => l.day === day && l.kind === kind).length;
      commit({ dogLogs: [...get().dogLogs, ...logs] },
        todayAll < 12 ? { domain: 'dogs', key: `d:${day}:${kind}:${sameKind}`, amount: (kind === 'walk' ? 8 : 5) * logs.length } : undefined);
    },
    deleteDogLog: (id) => commit({ dogLogs: get().dogLogs.filter(l => l.id !== id) }),

    addReminder: ({ dogId, title, due, everyDays }) => {
      if (!title.trim()) return 'Give the reminder a title.';
      if (!isValidDay(due)) return 'Date must look like 2026-12-31.';
      if (!get().dogs.some(d => d.id === dogId)) return 'Pick a dog.';
      const r: Reminder = { id: uid(), dogId, title: title.trim().slice(0, 60), due, everyDays: everyDays && everyDays > 0 ? Math.round(everyDays) : null };
      commit({ reminders: [...get().reminders, r] });
      return null;
    },
    updateReminder: (id, r) => {
      if (!r.title.trim()) return 'Give the reminder a title.';
      if (!isValidDay(r.due)) return 'Date must look like 2026-12-31.';
      commit({ reminders: get().reminders.map(x => (x.id === id ? { ...x, title: r.title.trim().slice(0, 60), due: r.due, everyDays: r.everyDays && r.everyDays > 0 ? Math.round(r.everyDays) : null } : x)) });
      return null;
    },
    completeReminder: (id) => {
      const r = get().reminders.find(x => x.id === id);
      if (!r) return;
      const today = dayKey();
      const nd = nextDue(r, today);
      const reminders = nd
        ? get().reminders.map(x => (x.id === id ? { ...x, due: nd } : x))
        : get().reminders.filter(x => x.id !== id);
      commit({ reminders }, { domain: 'dogs', key: `r:${id}:${today}`, amount: 15 });
    },
    deleteReminder: (id) => commit({ reminders: get().reminders.filter(r => r.id !== id) }),

    addThaiXp: (delta) => {
      if (!(delta > 0)) return;
      const day = dayKey();
      commit({ thaiXp: { ...get().thaiXp, [day]: (get().thaiXp[day] ?? 0) + delta } });
    },
  };
});

// Mirror Thai lesson XP into per-day totals so "lessons this week" and the
// daily quest work. Only genuine lesson/practice gains count: the first load
// (0 → saved XP) and a cloud-restore jump are not "earned today".
let tracking = false;
export function startThaiXpTracking(subscribe: (cb: (xp: number, loaded: boolean) => void) => () => void): () => void {
  if (tracking) return () => {};
  tracking = true;
  let prevXp = -1;
  const off = subscribe((xp, loaded) => {
    if (!loaded) { prevXp = -1; return; }
    if (prevXp >= 0 && xp > prevXp && xp - prevXp <= 150) useLifeStore.getState().addThaiXp(xp - prevXp);
    prevXp = xp;
  });
  return () => { tracking = false; off(); };
}
