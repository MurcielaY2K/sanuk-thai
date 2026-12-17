import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageKeys } from '../constants/storageKeys';
import {
  LifeState, ActivityUnit, emptyState, DEFAULT_TARGETS, Targets, HealthDay, MoneyEntry, MoneyKind,
  Dog, DogLog, DogLogKind, Reminder, DocItem, DocKind, AttrId, Tracker, Task, ModuleCfg, isAttrId, isBuiltin,
  moveToAttr, reorderModule, questsForDay, activityRatio, dogWalks, dogMeals, dayKey, isValidDay, nextDue, uid, daysBetween,
} from '../lib/life';
import { putImage, deleteImage, imageKeys } from '../lib/imageStore';

export const docImageKey = (id: string) => `doc:${id}`;
export const dogImageKey = (id: string) => `dog:${id}`;

export type DogProfile = Omit<Dog, 'id' | 'hasPhoto'>;
export type DocFields = Omit<DocItem, 'id' | 'hasImage'>;

// All personal data lives here, on this device. Nothing in this store is ever
// sent to a server.


interface LifeStore extends LifeState {
  portrait: string | null;
  isLoaded: boolean;
  // bumped whenever a stored picture changes, so open screens re-read it
  imgRev: Record<string, number>;

  load: () => Promise<void>;
  replaceAll: (s: LifeState) => void;
  setName: (name: string) => void;
  setTargets: (t: Partial<Targets>) => void;
  setPortrait: (dataUrl: string | null) => void;

  logHealth: (day: string, patch: Partial<Omit<HealthDay, 'byType'>>) => void;
  addHealth: (day: string, field: 'workoutMin' | 'alcohol', delta: number) => void;
  // minutes of one kind of activity (negative undoes); the day's total follows
  addActivity: (day: string, typeId: string, delta: number) => void;
  addActivityType: (a: { name: string; emoji: string; unit: ActivityUnit; goal: number | null }) => string | null;
  updateActivityType: (id: string, a: { name: string; emoji: string; unit: ActivityUnit; goal: number | null }) => string | null;
  deleteActivityType: (id: string) => void;

  addMoney: (e: { kind: MoneyKind; amount: number; category: string; note: string; day?: string }) => string | null;
  updateMoney: (id: string, p: { amount: number; category: string; note: string; day: string }) => string | null;
  deleteMoney: (id: string) => void;
  setNoSpend: (day: string, on: boolean) => void;

  addDog: (d: Partial<DogProfile> & { name: string }) => string | null;
  updateDog: (id: string, d: Partial<DogProfile>) => string | null;
  setDogPhoto: (id: string, dataUrl: string | null) => Promise<string | null>;
  deleteDog: (id: string) => void;
  addDoc: (d: DocFields, image: string | null) => Promise<string | null>;
  updateDoc: (id: string, d: Partial<DocFields>, image?: string | null) => Promise<string | null>;
  deleteDoc: (id: string) => void;

  // where things live and what they are called
  setModuleAttr: (id: string, attr: AttrId) => void;
  moveModule: (id: string, dir: -1 | 1) => void;
  renameModule: (id: string, title: string) => void;
  setModuleHidden: (id: string, hidden: boolean) => void;
  resetLayout: () => void;

  // trackers you define yourself
  addTracker: (t: { name: string; emoji: string; unit: string; target: number; period: 'day' | 'week'; direction: 'atLeast' | 'atMost'; attr: AttrId }) => string | null;
  updateTracker: (id: string, t: Partial<Pick<Tracker, 'name' | 'emoji' | 'unit' | 'target' | 'period' | 'direction'>>) => string | null;
  deleteTracker: (id: string) => void;
  logTracker: (id: string, day: string, value: number | null) => void;

  // your own daily tasks
  addTask: (attr: AttrId, title: string, repeat?: boolean) => string | null;
  renameTask: (id: string, title: string, repeat?: boolean) => string | null;
  deleteTask: (id: string) => void;
  toggleTask: (id: string, day?: string) => void;
  // one tap on a to-do from the dashboard; false = this one can't be ticked here (open its page instead)
  quickQuest: (questId: string, day?: string) => boolean;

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
    money: s.money, noSpend: s.noSpend, dogs: s.dogs, dogLogs: s.dogLogs, reminders: s.reminders, docs: s.docs,
    layout: s.layout, trackers: s.trackers, tasks: s.tasks, activities: s.activities,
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
    alcoholMaxWeek: clampN(num(t.alcoholMaxWeek, DEFAULT_TARGETS.alcoholMaxWeek), 0, 100),
    weightGoalKg: numOrNull(t.weightGoalKg),
    monthlyBudget: numOrNull(t.monthlyBudget),
    savingsGoal: numOrNull(t.savingsGoal),
    savingsStart: num(t.savingsStart, 0),
    dogWalksPerDay: Math.max(1, num(t.dogWalksPerDay, DEFAULT_TARGETS.dogWalksPerDay)),
    dogMealsPerDay: Math.max(1, num(t.dogMealsPerDay, DEFAULT_TARGETS.dogMealsPerDay)),
  };

  if (Array.isArray(raw.activities)) {
    const seenA = new Set<string>();
    out.activities = [];
    for (const a of raw.activities.slice(0, 40)) {
      if (!isObj(a) || typeof a.id !== 'string' || !a.id || a.id.length > 40 || seenA.has(a.id) || typeof a.name !== 'string' || !a.name.trim()) continue;
      seenA.add(a.id);
      out.activities.push({ id: a.id, name: a.name.trim().slice(0, 24), emoji: String(a.emoji || '🏃').slice(0, 8),
        unit: a.unit === 'reps' ? 'reps' : 'min',
        goal: ((g: unknown) => (typeof g === 'number' && Number.isFinite(g) && g > 0 ? Math.min(100000, Math.round(g)) : null))(a.goal ?? a.weeklyMin) });
    }
  }

  if (isObj(raw.health)) {
    for (const [day, h] of Object.entries(raw.health)) {
      if (!isValidDay(day) || !isObj(h)) continue;
      const d: HealthDay = {};
      if (typeof h.sleepH === 'number' && h.sleepH >= 0 && h.sleepH <= 24) d.sleepH = h.sleepH;
      if (typeof h.workoutMin === 'number' && h.workoutMin >= 0 && h.workoutMin <= 1440) d.workoutMin = h.workoutMin;
      if (isObj(h.byType)) {
        const bt: Record<string, number> = {};
        for (const [k, v] of Object.entries(h.byType)) if (k.length <= 40 && typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100000) bt[k] = v;
        if (Object.keys(bt).length) d.byType = bt;
      }
      if (typeof h.alcohol === 'number' && h.alcohol >= 0 && h.alcohol <= 100) d.alcohol = h.alcohol;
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
      .map((d: any): Dog => ({
        id: d.id, name: d.name.slice(0, 30), breed: String(d.breed ?? '').slice(0, 40),
        birthday: typeof d.birthday === 'string' && isValidDay(d.birthday) ? d.birthday : null,
        emoji: String(d.emoji || '🐕').slice(0, 8), notes: String(d.notes ?? '').slice(0, 600),
        sex: d.sex === 'm' || d.sex === 'f' ? d.sex : '', color: String(d.color ?? '').slice(0, 40),
        microchip: String(d.microchip ?? '').slice(0, 30), neutered: typeof d.neutered === 'boolean' ? d.neutered : null,
        vet: String(d.vet ?? '').slice(0, 60), vetPhone: String(d.vetPhone ?? '').slice(0, 30), hasPhoto: d.hasPhoto === true,
      }));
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
  const DOC_KINDS = ['vaccine', 'medical', 'pedigree', 'other'];
  if (Array.isArray(raw.docs)) {
    // Dog records only. (Personal documents such as passports are not supported
    // and are dropped if an older copy or a backup contains any.)
    out.docs = raw.docs.filter((d: any) => isObj(d) && typeof d.id === 'string' && DOC_KINDS.includes(d.kind)
      && dogIds.has(d.owner) && typeof d.title === 'string')
      .map((d: any): DocItem => ({
        id: d.id, owner: d.owner, kind: d.kind, title: d.title.slice(0, 60),
        date: typeof d.date === 'string' && isValidDay(d.date) ? d.date : null,
        expires: typeof d.expires === 'string' && isValidDay(d.expires) ? d.expires : null,
        number: String(d.number ?? '').slice(0, 40), notes: String(d.notes ?? '').slice(0, 300), hasImage: d.hasImage === true,
      }));
  }
  if (isObj(raw.thaiXp)) for (const [d, v] of Object.entries(raw.thaiXp)) if (isValidDay(d) && typeof v === 'number' && v >= 0) out.thaiXp[d] = v;
  if (isObj(raw.xp)) {
    // Older saves kept XP per area ({health, money, dogs}); per-module keys replace them.
    const legacy: Record<string, string> = { health: 'sleep', money: 'spending' };
    for (const [k, v] of Object.entries(raw.xp)) {
      if (typeof v !== 'number' || !(v >= 0) || !Number.isFinite(v)) continue;
      const key = legacy[k] ?? k;
      if (key.length <= 40) out.xp[key] = (out.xp[key] ?? 0) + v;
    }
  }
  if (Array.isArray(raw.trackers)) {
    const seen = new Set<string>();
    for (const t of raw.trackers) {
      if (!isObj(t) || typeof t.id !== 'string' || seen.has(t.id) || isBuiltin(t.id) || typeof t.name !== 'string' || !t.name.trim()) continue;
      if (!(Number.isFinite(t.target) && t.target > 0)) continue;
      seen.add(t.id);
      const log: Record<string, number> = {};
      if (isObj(t.log)) for (const [d, v] of Object.entries(t.log)) if (isValidDay(d) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e6) log[d] = v;
      out.trackers.push({
        id: t.id, name: t.name.trim().slice(0, 30), emoji: String(t.emoji || '📈').slice(0, 8), unit: String(t.unit ?? '').slice(0, 12),
        target: t.target, period: t.period === 'week' ? 'week' : 'day', direction: t.direction === 'atMost' ? 'atMost' : 'atLeast',
        log, createdDay: typeof t.createdDay === 'string' && isValidDay(t.createdDay) ? t.createdDay : out.createdDay,
      });
    }
  }
  if (isObj(raw.layout)) {
    const known = new Set<string>([...out.trackers.map(t => t.id)]);
    for (const [id, c] of Object.entries(raw.layout)) {
      if (!(known.has(id) || isBuiltin(id)) || !isObj(c)) continue;
      const cfg: ModuleCfg = {};
      if (isAttrId(c.attr)) cfg.attr = c.attr;
      if (typeof c.order === 'number' && Number.isFinite(c.order)) cfg.order = c.order;
      if (typeof c.title === 'string' && c.title.trim()) cfg.title = c.title.trim().slice(0, 40);
      if (c.hidden === true) cfg.hidden = true;
      out.layout[id] = cfg;
    }
  }
  if (Array.isArray(raw.tasks)) {
    const seen = new Set<string>();
    for (const k of raw.tasks) {
      if (!isObj(k) || typeof k.id !== 'string' || seen.has(k.id) || !isAttrId(k.attr) || typeof k.title !== 'string' || !k.title.trim()) continue;
      seen.add(k.id);
      const done = Array.isArray(k.done) ? [...new Set(k.done.filter((d: unknown): d is string => typeof d === 'string' && isValidDay(d)))].sort() as string[] : [];
      out.tasks.push({ id: k.id, attr: k.attr, title: k.title.trim().slice(0, 80), createdDay: typeof k.createdDay === 'string' && isValidDay(k.createdDay) ? k.createdDay : out.createdDay, repeat: k.repeat !== false, done });
    }
  }
  if (isObj(raw.awarded)) for (const k of Object.keys(raw.awarded)) out.awarded[k] = true;
  return out;
}

// Deletes stored pictures that no record points at. Only ever runs after a
// successful read of the saved data, so a bad read can never wipe pictures.
async function gcImages(s: LifeState) {
  try {
    const keep = new Set<string>([...s.docs.map(d => docImageKey(d.id)), ...s.dogs.filter(d => d.hasPhoto).map(d => dogImageKey(d.id))]);
    for (const k of await imageKeys()) if (!keep.has(k)) await deleteImage(k);
  } catch { /* best effort */ }
}

const clampNum = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
function clampN(n: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, n)); }

const KINDS: DocKind[] = ['vaccine', 'medical', 'pedigree', 'other'];
function validateDoc(d: DocFields, dogs: Dog[]): string | null {
  if (!KINDS.includes(d.kind)) return 'Pick what kind of document this is.';
  if (!d.title.trim()) return 'Give it a title.';
  if (!dogs.some(g => g.id === d.owner)) return 'That dog no longer exists.';
  if (d.date && !isValidDay(d.date)) return 'Dates must look like 2026-12-31.';
  if (d.expires && !isValidDay(d.expires)) return 'Dates must look like 2026-12-31.';
  return null;
}
function cleanDoc(d: DocFields): DocFields {
  return {
    owner: d.owner, kind: d.kind, title: d.title.trim().slice(0, 60),
    date: d.date || null, expires: d.expires || null,
    number: (d.number ?? '').trim().slice(0, 40), notes: (d.notes ?? '').trim().slice(0, 300),
  };
}

export const useLifeStore = create<LifeStore>((set, get) => {
  // Apply a change, persist it, and optionally grant one-time XP.
  const commit = (patch: Partial<LifeState>, award?: { mod: string; key: string; amount: number }) => {
    set(prev => {
      const next: Partial<LifeState> = { ...patch };
      if (award && !prev.awarded[award.key]) {
        next.xp = { ...prev.xp, [award.mod]: (prev.xp[award.mod] ?? 0) + award.amount };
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
    imgRev: {},

    load: async () => {
      try {
        const [raw, portrait] = await Promise.all([
          AsyncStorage.getItem(StorageKeys.life),
          AsyncStorage.getItem(StorageKeys.lifePortrait),
        ]);
        const state = raw ? sanitize(JSON.parse(raw)) : emptyState();
        set({ ...state, portrait: portrait || null, isLoaded: true });
        if (!raw) persist(get());          // pin the start date of a brand-new tracker
        else {
          persist(get());                  // writes the migrated shape back
          void gcImages(state);            // drop pictures nothing refers to (e.g. removed document types)
        }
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
      for (const [k, v] of Object.entries(patch) as [Exclude<keyof HealthDay, 'byType'>, number | undefined][]) {
        if (v === undefined || !Number.isFinite(v)) { delete merged[k]; continue; }
        merged[k] = k === 'sleepH' ? clampNum(v, 0, 24)
          : k === 'workoutMin' ? clampNum(v, 0, 1440)
          : k === 'alcohol' ? clampNum(Math.round(v * 10) / 10, 0, 100)
          : k === 'weightKg' ? clampNum(v, 1, 700)
          : clampNum(Math.round(v), 1, 5);
      }
      const keys = Object.keys(patch) as Exclude<keyof HealthDay, 'byType'>[];
      // Drinks are logged honestly, never rewarded: alcohol earns no XP.
      const firstField = keys.find(k => k !== 'alcohol' && patch[k] !== undefined && cur[k] === undefined);
      const modOf: Record<string, string> = { sleepH: 'sleep', workoutMin: 'move', mood: 'mood', weightKg: 'weight' };
      // Fixing up an older day is always allowed, but only today and yesterday earn XP.
      const age = daysBetween(day, dayKey());
      commit({ health: { ...get().health, [day]: merged } },
        firstField && age >= 0 && age <= 1 ? { mod: modOf[firstField] ?? 'sleep', key: `h:${firstField}:${day}`, amount: 10 } : undefined);
    },

    addHealth: (day, field, delta) => {
      const cur = get().health[day]?.[field] ?? 0;
      get().logHealth(day, { [field]: Math.max(0, cur + delta) });
    },

    addActivity: (day, typeId, delta) => {
      const type = get().activities.find(a => a.id === typeId);
      if (!isValidDay(day) || !type || !Number.isFinite(delta)) return;
      const cur = get().health[day] ?? {};
      const oldV = cur.byType?.[typeId] ?? 0;
      const newV = clampNum(Math.round(oldV + delta), 0, type.unit === 'reps' ? 100000 : 1440);
      const diff = newV - oldV;
      if (diff === 0) return;
      // Minutes feed the day's active-minutes total (and its XP); reps are counted on their own.
      if (type.unit === 'min') get().logHealth(day, { workoutMin: Math.max(0, (cur.workoutMin ?? 0) + diff) });
      const byType = { ...(cur.byType ?? {}) };
      if (newV > 0) byType[typeId] = newV; else delete byType[typeId];
      const h = { ...(get().health[day] ?? {}) };
      if (Object.keys(byType).length) h.byType = byType; else delete h.byType;
      const award = type.unit === 'reps' && oldV === 0 && newV > 0 && (() => { const a = daysBetween(day, dayKey()); return a >= 0 && a <= 1; })()
        ? { mod: 'move', key: `h:reps:${day}`, amount: 10 } : undefined;
      commit({ health: { ...get().health, [day]: h } }, award);
    },

    addActivityType: a => {
      const name = a.name.trim();
      if (!name) return 'Give the activity a name.';
      if (get().activities.length >= 30) return 'That is plenty of activity types.';
      if (get().activities.some(x => x.name.toLowerCase() === name.toLowerCase())) return 'You already have one with that name.';
      if (a.goal !== null && !(a.goal > 0 && a.goal <= 100000)) return 'A weekly goal should be above 0 (or leave it empty).';
      commit({ activities: [...get().activities, { id: uid(), name: name.slice(0, 24), emoji: (a.emoji || '🏃').slice(0, 8), unit: a.unit === 'reps' ? 'reps' : 'min', goal: a.goal === null ? null : Math.round(a.goal) }] });
      return null;
    },
    updateActivityType: (id, a) => {
      const name = a.name.trim();
      if (!name) return 'Give the activity a name.';
      if (get().activities.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return 'You already have one with that name.';
      if (a.goal !== null && !(a.goal > 0 && a.goal <= 100000)) return 'A weekly goal should be above 0 (or leave it empty).';
      commit({ activities: get().activities.map(x => (x.id !== id ? x : { ...x, name: name.slice(0, 24), emoji: (a.emoji || x.emoji).slice(0, 8), unit: a.unit === 'reps' ? 'reps' : 'min', goal: a.goal === null ? null : Math.round(a.goal) })) });
      return null;
    },
    // Past minutes stay in the day totals; only the label for that type goes.
    deleteActivityType: id => {
      const health: Record<string, HealthDay> = {};
      for (const [d, h] of Object.entries(get().health)) {
        if (h.byType && id in h.byType) { const bt = { ...h.byType }; delete bt[id]; const n = { ...h }; if (Object.keys(bt).length) n.byType = bt; else delete n.byType; health[d] = n; } else health[d] = h;
      }
      commit({ activities: get().activities.filter(x => x.id !== id), health });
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
        n < 5 ? { mod: kind === 'saving' ? 'savings' : 'spending', key: `m:${d}:${n}`, amount: kind === 'saving' && amount > 0 ? 8 : 3 } : undefined);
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
      commit({ noSpend: ns }, on ? { mod: 'spending', key: `ns:${day}`, amount: 5 } : undefined);
    },

    addDog: (d) => {
      if (!d.name.trim()) return 'Give your dog a name.';
      if (d.birthday && !isValidDay(d.birthday)) return 'Birthday must look like 2021-04-17.';
      const dog: Dog = {
        id: uid(), name: d.name.trim().slice(0, 30), breed: (d.breed ?? '').trim().slice(0, 40),
        birthday: d.birthday ?? null, emoji: d.emoji ?? '🐕', notes: (d.notes ?? '').trim().slice(0, 600),
        sex: d.sex ?? '', color: (d.color ?? '').trim().slice(0, 40), microchip: (d.microchip ?? '').trim().slice(0, 30),
        neutered: d.neutered ?? null, vet: (d.vet ?? '').trim().slice(0, 60), vetPhone: (d.vetPhone ?? '').trim().slice(0, 30),
        hasPhoto: false,
      };
      commit({ dogs: [...get().dogs, dog] });
      return null;
    },
    updateDog: (id, d) => {
      if (d.name !== undefined && !d.name.trim()) return 'Give your dog a name.';
      if (d.birthday && !isValidDay(d.birthday)) return 'Birthday must look like 2021-04-17.';
      commit({ dogs: get().dogs.map(x => (x.id !== id ? x : {
        ...x, ...d,
        name: (d.name ?? x.name).trim().slice(0, 30), breed: (d.breed ?? x.breed).trim().slice(0, 40),
        notes: (d.notes ?? x.notes).trim().slice(0, 600), color: (d.color ?? x.color).trim().slice(0, 40),
        microchip: (d.microchip ?? x.microchip).trim().slice(0, 30), vet: (d.vet ?? x.vet).trim().slice(0, 60),
        vetPhone: (d.vetPhone ?? x.vetPhone).trim().slice(0, 30),
        birthday: d.birthday === undefined ? x.birthday : d.birthday || null,
      })) });
      return null;
    },
    setDogPhoto: async (id, dataUrl) => {
      try {
        if (dataUrl) await putImage(dogImageKey(id), dataUrl); else await deleteImage(dogImageKey(id));
      } catch (e: any) { return e?.message ?? 'Could not save the picture.'; }
      set(prev => ({ imgRev: { ...prev.imgRev, [dogImageKey(id)]: (prev.imgRev[dogImageKey(id)] ?? 0) + 1 } }));
      commit({ dogs: get().dogs.map(x => (x.id === id ? { ...x, hasPhoto: !!dataUrl } : x)) });
      return null;
    },
    deleteDog: (id) => {
      const gone = get().docs.filter(d => d.owner === id);
      gone.forEach(d => { deleteImage(docImageKey(d.id)); });
      deleteImage(dogImageKey(id));
      commit({
        dogs: get().dogs.filter(d => d.id !== id),
        dogLogs: get().dogLogs.filter(l => l.dogId !== id),
        reminders: get().reminders.filter(r => r.dogId !== id),
        docs: get().docs.filter(d => d.owner !== id),
      });
    },

    // ── documents & pictures ──────────────────────────────────────────────
    addDoc: async (d, image) => {
      const err = validateDoc(d, get().dogs);
      if (err) return err;
      const id = uid();
      try { if (image) await putImage(docImageKey(id), image); }
      catch (e: any) { return e?.message ?? 'Could not save the picture.'; }
      const doc: DocItem = { ...cleanDoc(d), id, hasImage: !!image };
      set(prev => ({ imgRev: { ...prev.imgRev, [docImageKey(id)]: 1 } }));
      commit({ docs: [...get().docs, doc] });
      return null;
    },
    updateDoc: async (id, d, image) => {
      const cur = get().docs.find(x => x.id === id);
      if (!cur) return 'That document no longer exists.';
      const merged = { ...cur, ...d };
      const err = validateDoc(merged, get().dogs);
      if (err) return err;
      try {
        if (image) await putImage(docImageKey(id), image);
        else if (image === null) await deleteImage(docImageKey(id));
      } catch (e: any) { return e?.message ?? 'Could not save the picture.'; }
      if (image !== undefined) set(prev => ({ imgRev: { ...prev.imgRev, [docImageKey(id)]: (prev.imgRev[docImageKey(id)] ?? 0) + 1 } }));
      commit({ docs: get().docs.map(x => (x.id === id ? { ...cleanDoc(merged), id, hasImage: image === undefined ? x.hasImage : !!image } : x)) });
      return null;
    },
    deleteDoc: (id) => {
      deleteImage(docImageKey(id));
      commit({ docs: get().docs.filter(d => d.id !== id) });
    },

    // ── layout ────────────────────────────────────────────────────────────
    setModuleAttr: (id, attr) => {
      if (!isAttrId(attr)) return;
      if (!isBuiltin(id) && !get().trackers.some(t => t.id === id)) return;
      commit({ layout: moveToAttr(snapshot(get()), id, attr) });
    },
    moveModule: (id, dir) => commit({ layout: reorderModule(snapshot(get()), id, dir) }),
    renameModule: (id, title) => {
      if (!isBuiltin(id) && !get().trackers.some(t => t.id === id)) return;
      const t = title.trim().slice(0, 40);
      const cur = { ...get().layout[id] };
      if (t) cur.title = t; else delete cur.title;
      commit({ layout: { ...get().layout, [id]: cur } });
    },
    setModuleHidden: (id, hidden) => {
      if (!isBuiltin(id) && !get().trackers.some(t => t.id === id)) return;
      const cur = { ...get().layout[id] };
      if (hidden) cur.hidden = true; else delete cur.hidden;
      commit({ layout: { ...get().layout, [id]: cur } });
    },
    // Back to the original arrangement. Custom trackers keep their place.
    resetLayout: () => {
      const keep: Record<string, ModuleCfg> = {};
      for (const t of get().trackers) if (get().layout[t.id]) keep[t.id] = get().layout[t.id];
      commit({ layout: keep });
    },

    // ── trackers ──────────────────────────────────────────────────────────
    addTracker: (t) => {
      const name = t.name.trim();
      if (!name) return 'Give it a name.';
      if (!(Number.isFinite(t.target) && t.target > 0)) return 'The target must be a number above 0.';
      if (t.target > 1e6) return 'That target is too large.';
      if (!isAttrId(t.attr)) return 'Pick where it belongs.';
      if (get().trackers.length >= 60) return 'That is plenty of trackers already.';
      const id = `tr${uid()}`;
      const tracker: Tracker = {
        id, name: name.slice(0, 30), emoji: t.emoji || '📈', unit: t.unit.trim().slice(0, 12), target: t.target,
        period: t.period, direction: t.direction, log: {}, createdDay: dayKey(),
      };
      const layout = moveToAttr({ ...snapshot(get()), trackers: [...get().trackers, tracker] }, id, t.attr);
      commit({ trackers: [...get().trackers, tracker], layout });
      return null;
    },
    updateTracker: (id, t) => {
      if (t.name !== undefined && !t.name.trim()) return 'Give it a name.';
      if (t.target !== undefined && !(Number.isFinite(t.target) && t.target > 0 && t.target <= 1e6)) return 'The target must be a number above 0.';
      commit({ trackers: get().trackers.map(x => (x.id !== id ? x : {
        ...x, ...t, name: (t.name ?? x.name).trim().slice(0, 30), unit: (t.unit ?? x.unit).trim().slice(0, 12),
      })) });
      return null;
    },
    deleteTracker: (id) => {
      const layout = { ...get().layout }; delete layout[id];
      const xp = { ...get().xp }; delete xp[id];
      commit({ trackers: get().trackers.filter(t => t.id !== id), layout, xp });
    },
    logTracker: (id, day, value) => {
      if (!isValidDay(day)) return;
      const tr = get().trackers.find(t => t.id === id);
      if (!tr) return;
      const log = { ...tr.log };
      if (value === null || !Number.isFinite(value)) delete log[day]; else log[day] = clampNum(Math.round(value * 100) / 100, 0, 1e6);
      const age = daysBetween(day, dayKey());
      commit({ trackers: get().trackers.map(t => (t.id === id ? { ...t, log } : t)) },
        tr.log[day] === undefined && value !== null && age >= 0 && age <= 1 ? { mod: id, key: `tr:${id}:${day}`, amount: 5 } : undefined);
    },

    // ── daily tasks ───────────────────────────────────────────────────────
    addTask: (attr, title, repeat = false) => {
      if (!isAttrId(attr)) return 'Pick a category.';
      const t = title.trim();
      if (!t) return 'Write the task first.';
      if (get().tasks.length >= 200) return 'That is plenty of tasks already.';
      commit({ tasks: [...get().tasks, { id: uid(), attr, title: t.slice(0, 80), createdDay: dayKey(), repeat: !!repeat, done: [] }] });
      return null;
    },
    renameTask: (id, title, repeat) => {
      const t = title.trim();
      if (!t) return 'Write the task first.';
      commit({ tasks: get().tasks.map(k => (k.id === id ? { ...k, title: t.slice(0, 80), repeat: repeat === undefined ? k.repeat : repeat } : k)) });
      return null;
    },
    deleteTask: (id) => commit({ tasks: get().tasks.filter(k => k.id !== id) }),
    toggleTask: (id, onDay) => {
      const day = onDay && isValidDay(onDay) ? onDay : dayKey();
      const task = get().tasks.find(k => k.id === id);
      if (!task) return;
      const on = !task.done.includes(day);
      const done = on ? [...task.done, day].sort() : task.done.filter(d => d !== day);
      const age = daysBetween(day, dayKey());
      commit({ tasks: get().tasks.map(k => (k.id === id ? { ...k, done } : k)) },
        on && age >= 0 && age <= 1 ? { mod: `task:${task.attr}`, key: `tk:${id}:${day}`, amount: 5 } : undefined);
    },

    quickQuest: (questId, onDay) => {
      const day = onDay && isValidDay(onDay) ? onDay : dayKey();
      const snap = snapshot(get());
      const q = questsForDay(snap, day).find(x => x.id === questId);
      if (!q) return false;
      const g = get();
      if (q.taskId) { g.toggleTask(q.taskId, day); return true; }
      if (questId === 'sleep') { g.logHealth(day, { sleepH: q.done ? undefined : snap.targets.sleepHours }); return true; }
      if (questId.startsWith('act:')) {
        const a = snap.activities.find(x => x.id === questId.slice(4));
        if (!a) return false;
        const cur = snap.health[day]?.byType?.[a.id] ?? 0;
        if (q.done) g.addActivity(day, a.id, -cur);
        else g.addActivity(day, a.id, (a.goal ?? (a.unit === 'min' ? 10 : 20)) - cur);
        return true;
      }
      if (questId === 'walks' || questId === 'meals') {
        const kind = questId === 'walks' ? 'walk' : 'feed';
        const need = questId === 'walks' ? snap.targets.dogWalksPerDay : snap.targets.dogMealsPerDay;
        const count = (id: string) => (questId === 'walks' ? dogWalks(snap, id, day) : dogMeals(snap, id, day));
        if (!q.done) { g.logDog(snap.dogs.filter(d => count(d.id) < need).map(d => d.id), kind, undefined, day); return true; }
        // ticking a finished one takes the last entry of the day back off each dog
        const drop = new Set<string>();
        for (const d of snap.dogs) { const last = snap.dogLogs.filter(l => l.dogId === d.id && l.day === day && l.kind === kind).sort((a, b) => b.ts - a.ts)[0]; if (last) drop.add(last.id); }
        commit({ dogLogs: get().dogLogs.filter(l => !drop.has(l.id)) });
        return true;
      }
      if (questId === 'money') {
        if (snap.money.some(e => e.day === day)) return true;     // entries exist; nothing to untick here
        g.setNoSpend(day, !snap.noSpend[day]); return true;
      }
      if (questId.startsWith('t:')) {
        const tr = snap.trackers.find(x => x.id === questId.slice(2));
        if (!tr) return false;
        g.logTracker(tr.id, day, q.done ? null : tr.target); return true;
      }
      return false;
    },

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
        todayAll < 12 ? { mod: 'dogs', key: `d:${day}:${kind}:${sameKind}`, amount: (kind === 'walk' ? 8 : 5) * logs.length } : undefined);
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
      commit({ reminders }, { mod: 'dogs', key: `r:${id}:${today}`, amount: 15 });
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
