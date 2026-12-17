// Pure logic for the personal dashboard: data shapes, defaults, dates, stat
// scores, daily quests, streaks and levels. No storage and no React in here,
// so it can be unit-tested on its own (scripts/test-life.mjs).

// ── Attributes: the seven RPG-style stats on the home screen ────────────────
export type AttrId = 'intelligence' | 'charisma' | 'strength' | 'finance' | 'animal' | 'creativity' | 'business';

export interface AttrDef { id: AttrId; label: string; short: string; emoji: string; color: string; dark: string; blurb: string }

export const ATTRS: AttrDef[] = [
  { id: 'intelligence', label: 'Intelligence', short: 'INT', emoji: '🧠', color: '#8f7be8', dark: '#6f57d4', blurb: 'Learning, languages and knowledge' },
  { id: 'charisma',     label: 'Charisma',     short: 'CHA', emoji: '✨', color: '#e2557c', dark: '#c23a60', blurb: 'People, presence and relationships' },
  { id: 'strength',     label: 'Strength',     short: 'STR', emoji: '💪', color: '#3f9d58', dark: '#2c7a41', blurb: 'Body, sleep, training and recovery' },
  { id: 'finance',      label: 'Finance',      short: 'FIN', emoji: '💰', color: '#dfa300', dark: '#b88600', blurb: 'Money in, money out, money saved' },
  { id: 'animal',       label: 'Animal',       short: 'ANI', emoji: '🐕', color: '#3f8fd4', dark: '#2a6faa', blurb: 'Your dogs and their care' },
  { id: 'creativity',   label: 'Creativity',   short: 'CRE', emoji: '🎨', color: '#1fa6a0', dark: '#157a76', blurb: 'Making things and having ideas' },
  { id: 'business',     label: 'Business',     short: 'BUS', emoji: '💼', color: '#6b7a99', dark: '#475577', blurb: 'Work, projects and growth' },
];
export const ATTR_IDS: AttrId[] = ATTRS.map(a => a.id);
export const ATTR_BY_ID = Object.fromEntries(ATTRS.map(a => [a.id, a])) as Record<AttrId, AttrDef>;
export const isAttrId = (v: unknown): v is AttrId => typeof v === 'string' && (ATTR_IDS as string[]).includes(v);

// ── Modules: the sections inside an attribute (movable, renamable, hideable) ─
export type BuiltinModule = 'thai' | 'sleep' | 'move' | 'alcohol' | 'weight' | 'mood' | 'spending' | 'savings' | 'dogs';
export const BUILTIN_MODULES: { id: BuiltinModule; title: string; emoji: string; attr: AttrId }[] = [
  { id: 'thai',     title: 'Thai study', emoji: '🪷', attr: 'intelligence' },
  { id: 'sleep',    title: 'Sleep',      emoji: '😴', attr: 'strength' },
  { id: 'move',     title: 'Activity',   emoji: '🏃', attr: 'strength' },
  { id: 'alcohol',  title: 'Alcohol',    emoji: '🍺', attr: 'strength' },
  { id: 'weight',   title: 'Weight',     emoji: '⚖️', attr: 'strength' },
  { id: 'mood',     title: 'Mood',       emoji: '🙂', attr: 'strength' },
  { id: 'spending', title: 'Spending',   emoji: '💸', attr: 'finance' },
  { id: 'savings',  title: 'Savings',    emoji: '🎯', attr: 'finance' },
  { id: 'dogs',     title: 'Dogs',       emoji: '🐕', attr: 'animal' },
];
export const isBuiltin = (id: string): id is BuiltinModule => BUILTIN_MODULES.some(m => m.id === id);

export interface ModuleCfg { attr?: AttrId; order?: number; title?: string; hidden?: boolean }

// A tracker you define yourself: any number you want to move over time.
export interface Tracker {
  id: string;
  name: string;
  emoji: string;
  unit: string;
  target: number;
  period: 'day' | 'week';
  direction: 'atLeast' | 'atMost';
  log: Record<string, number>;       // day → amount
  createdDay: string;
}

// Your own task. A repeating one comes back every day; a one-off stays on your list
// until you tick it, shows as done that day, then drops off.
export interface Task {
  id: string;
  attr: AttrId;
  title: string;
  createdDay: string;
  repeat: boolean;
  done: string[];                    // days it was ticked off
}
// Is the task on your list on this day?
export const taskActiveOn = (k: Task, day: string) =>
  k.createdDay <= day && (k.repeat || k.done.length === 0 || day <= k.done[0]);

// ── Data ────────────────────────────────────────────────────────────────────
export interface Targets {
  thaiXpPerDay: number;
  wordGoal: number;            // words mastered
  sleepHours: number;
  workoutMinPerWeek: number;
  alcoholMaxWeek: number;      // standard drinks (10 g alcohol) per 7 days
  weightGoalKg: number | null;
  monthlyBudget: number | null;
  savingsGoal: number | null;
  savingsStart: number;        // already saved when you started tracking
  dogWalksPerDay: number;      // per dog
  dogMealsPerDay: number;      // per dog
}

export const DEFAULT_TARGETS: Targets = {
  thaiXpPerDay: 30,
  wordGoal: 500,
  sleepHours: 7.5,
  workoutMinPerWeek: 150,
  alcoholMaxWeek: 7,
  weightGoalKg: null,
  monthlyBudget: null,
  savingsGoal: null,
  savingsStart: 0,
  dogWalksPerDay: 2,
  dogMealsPerDay: 2,
};

export interface HealthDay {
  sleepH?: number;
  workoutMin?: number;         // total active minutes that day (the sum of byType plus anything logged without a type)
  byType?: Record<string, number>;   // amount per activity type id (minutes or reps, per the type's unit)
  alcohol?: number;            // standard drinks (10 g pure alcohol each); a day with none logged counts as alcohol-free
  weightKg?: number;
  mood?: number;               // 1–5
}

// The kinds of activity you do, yours to edit. Each may carry its own weekly goal.
export type ActivityUnit = 'min' | 'reps';
// unit 'min' counts toward the day's active minutes; 'reps' (push-ups, pull-ups…) is counted on its own.
// goal = the daily amount that counts as done (empty = any amount counts)
export interface ActivityType { id: string; name: string; emoji: string; unit: ActivityUnit; goal: number | null }
// You add your own exercises; none are assumed.
export const DEFAULT_ACTIVITIES: ActivityType[] = [];
// How done an exercise is on a day, 0–1 (any amount counts when it has no goal).
export const activityRatio = (s: Pick<LifeState, 'health'>, a: ActivityType, day: string) => {
  const v = s.health[day]?.byType?.[a.id] ?? 0;
  return v <= 0 ? 0 : a.goal ? Math.min(1, v / a.goal) : 1;
};
// Amount of one type over the last 7 days.
export const activityWeekMin = (s: Pick<LifeState, 'health'>, typeId: string, today: string) =>
  eachDay(addDays(today, -6), today).reduce((n, d) => n + (s.health[d]?.byType?.[typeId] ?? 0), 0);

export type MoneyKind = 'expense' | 'income' | 'saving';
export interface MoneyEntry {
  id: string;
  day: string;
  kind: MoneyKind;
  amount: number;              // expense/income: > 0.  saving: signed (negative = withdrawal)
  category: string;
  note: string;
}

export const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Home', 'Bills', 'Dogs', 'Health', 'Fun', 'Shopping', 'Other'];
export const INCOME_CATEGORIES = ['Salary', 'Work', 'Other'];

export interface Dog {
  id: string;
  name: string;
  breed: string;
  birthday: string | null;     // YYYY-MM-DD
  emoji: string;
  notes: string;
  sex: '' | 'm' | 'f';
  color: string;
  microchip: string;
  neutered: boolean | null;
  vet: string;                 // clinic / vet name
  vetPhone: string;
  hasPhoto: boolean;           // the picture itself lives in the image store
}

// A dog's records (vaccines, vet papers…): the picture itself lives in the
// image store (id → data URL); this is the searchable record. owner = dog id.
export type DocKind = 'vaccine' | 'medical' | 'pedigree' | 'other';
export interface DocItem {
  id: string;
  owner: string;
  kind: DocKind;
  title: string;
  date: string | null;         // issued / given
  expires: string | null;      // expiry / next due
  number: string;
  notes: string;
  hasImage: boolean;
}

export type DogLogKind = 'walk' | 'feed' | 'meds' | 'vet' | 'groom' | 'weigh';
export const DOG_LOG_META: Record<DogLogKind, { label: string; emoji: string }> = {
  walk:  { label: 'Walk',  emoji: '🦮' },
  feed:  { label: 'Fed',   emoji: '🍖' },
  meds:  { label: 'Meds',  emoji: '💊' },
  vet:   { label: 'Vet',   emoji: '🩺' },
  groom: { label: 'Groom', emoji: '🛁' },
  weigh: { label: 'Weigh', emoji: '⚖️' },
};

export interface DogLog {
  id: string;
  dogId: string;
  day: string;
  ts: number;
  kind: DogLogKind;
  minutes?: number;
  value?: number;              // weigh: kg
  note?: string;
}

export interface Reminder {
  id: string;
  dogId: string;
  title: string;
  due: string;                 // YYYY-MM-DD
  everyDays: number | null;    // repeats, or one-off when null
}

export interface LifeState {
  version: 1;
  name: string;
  createdDay: string;
  targets: Targets;
  health: Record<string, HealthDay>;
  money: MoneyEntry[];
  noSpend: Record<string, true>;
  dogs: Dog[];
  dogLogs: DogLog[];
  reminders: Reminder[];
  docs: DocItem[];
  layout: Record<string, ModuleCfg>;       // where each module lives and what it is called
  trackers: Tracker[];
  tasks: Task[];
  activities: ActivityType[];
  thaiXp: Record<string, number>;          // Thai XP earned per day
  xp: Record<string, number>;              // XP per module (Thai study's XP is the lesson XP itself) and 'task:<attr>'
  awarded: Record<string, true>;           // one-time XP awards already given
}

export function emptyState(today: string = dayKey()): LifeState {
  return {
    version: 1,
    name: '',
    createdDay: today,
    targets: { ...DEFAULT_TARGETS },
    health: {},
    money: [],
    noSpend: {},
    dogs: [],
    dogLogs: [],
    reminders: [],
    docs: [],
    layout: {},
    trackers: [],
    tasks: [],
    activities: DEFAULT_ACTIVITIES.map(a => ({ ...a })),
    thaiXp: {},
    xp: {},
    awarded: {},
  };
}

// ── Dates (always LOCAL — a daily tracker must roll over at your midnight) ──
const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isValidDay(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return dayKey(parseDay(key)) === key;     // rejects 2026-02-31
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function daysBetween(a: string, b: string): number {
  // UTC midnights, so daylight-saving shifts can never make a day 23/25 hours.
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 4000; d = addDays(d, 1)) out.push(d);
  return out;
}

export const monthOf = (day: string) => day.slice(0, 7);
export function daysInMonth(day: string): number {
  const [y, m] = day.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

// ── Stat scores (0–100, or null while there is nothing to judge yet) ────────
export interface Ctx {
  today: string;
  masteredWords: number;       // from the Thai flashcard store
  thaiXpTotal: number;         // lifetime Thai lesson XP
}

export type StatId = string;

export interface Stat {
  id: StatId;
  module: string;              // the module (section) this stat belongs to
  label: string;
  score: number | null;
  value: string;               // short text under the label
  hint: string;                // what to do about it
  trend: number | null;        // change in score vs the previous 7 days (windowed stats only)
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number) => Math.round(n);

// Average of per-day ratios over the last 7 days. Past days with nothing
// logged count as 0 (that is the point); TODAY only counts once you've logged
// something, so a morning check doesn't punish you for the day not being over.
// Days before you started tracking are never counted.
function windowAvg(s: LifeState, today: string, ratio: (day: string) => number | null, since: string = s.createdDay): number | null {
  const startDay = addDays(today, -6) > since ? addDays(today, -6) : since;
  let sum = 0, n = 0;
  for (const d of eachDay(startDay, today)) {
    const r = ratio(d);
    if (d === today && r === null) continue;
    sum += r ?? 0;
    n++;
  }
  return n ? sum / n : null;
}

export const spentOn = (s: LifeState, month: string) =>
  s.money.filter(e => e.kind === 'expense' && monthOf(e.day) === month).reduce((t, e) => t + e.amount, 0);
export const incomeOn = (s: LifeState, month: string) =>
  s.money.filter(e => e.kind === 'income' && monthOf(e.day) === month).reduce((t, e) => t + e.amount, 0);
export const savedTotal = (s: LifeState) =>
  s.targets.savingsStart + s.money.filter(e => e.kind === 'saving').reduce((t, e) => t + e.amount, 0);

export function budgetScore(spent: number, budget: number, today: string): number {
  const pace = parseDay(today).getDate() / daysInMonth(today);
  const allowed = budget * pace;
  if (spent <= allowed) return 100;
  const room = Math.max(budget - allowed, budget * 0.1);
  return round(100 * clamp01(1 - (spent - allowed) / room));
}

export const dogWalks = (s: LifeState, dogId: string, day: string) =>
  s.dogLogs.filter(l => l.dogId === dogId && l.day === day && l.kind === 'walk').length;
export const dogMeals = (s: LifeState, dogId: string, day: string) =>
  s.dogLogs.filter(l => l.dogId === dogId && l.day === day && l.kind === 'feed').length;

export const fmtMoney = (n: number) =>
  Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Compact form for tight spots: 950, 1.3k, 30k, 2.5M.
export function fmtShort(n: number): string {
  const a = Math.abs(n), sign = n < 0 ? '−' : '';
  const trim = (x: number) => String(Math.round(x * 10) / 10).replace(/\.0$/, '');
  if (a >= 1e6) return `${sign}${trim(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}${trim(a / 1e3)}k`;
  return `${sign}${Math.round(a)}`;
}

// Alcohol: total standard drinks over the last 7 days against your weekly
// limit — 100 at or under it, fading to 0 at double. A single heavy day
// (5+ drinks) caps the score at 60 whatever the weekly total. Days with
// nothing logged count as alcohol-free, so you only ever log when you drink.
export const HEAVY_DAY_DRINKS = 5;
export function alcoholScore(total: number, limit: number, heavyDays: number): number {
  const base = limit <= 0 ? (total <= 0 ? 100 : 0) : total <= limit ? 100 : round(100 * clamp01(1 - (total - limit) / limit));
  return heavyDays > 0 ? Math.min(base, 60) : base;
}
export const fmt1 = (n: number) => String(Math.round(n * 10) / 10);

// Stat ids whose score is a rolling 7-day figure, so "previous 7 days" is meaningful.
const WINDOWED: StatId[] = ['lessons', 'sleep', 'move', 'alcohol', 'walks'];

export function computeStats(s: LifeState, ctx: Ctx): Stat[] {
  const now = computeStatsAt(s, ctx);
  // Compare with the same measure one week earlier — needs 8+ days of history.
  const weekAgo = addDays(ctx.today, -7);
  if (weekAgo < s.createdDay) return now;
  const before = computeStatsAt(s, { ...ctx, today: weekAgo });
  return now.map(st => {
    const b = before.find(x => x.id === st.id);
    return WINDOWED.includes(st.id) && st.score !== null && b?.score != null
      ? { ...st, trend: st.score - b.score } : st;
  });
}

export function computeStatsAt(s: LifeState, ctx: Ctx): Stat[] {
  const { today } = ctx;
  const t = s.targets;
  const out: Stat[] = [];

  // Thai study consistency
  const lessons = windowAvg(s, today, d =>
    s.thaiXp[d] === undefined ? null : clamp01(s.thaiXp[d] / Math.max(1, t.thaiXpPerDay)));
  out.push({
    id: 'lessons', module: 'thai', label: 'LESSONS',
    score: lessons === null ? null : round(lessons * 100),
    value: `${s.thaiXp[today] ?? 0}/${t.thaiXpPerDay} xp`,
    hint: `Earn ${t.thaiXpPerDay} Thai XP a day`,
    trend: null,
  });

  // Vocabulary mastery
  out.push({
    id: 'words', module: 'thai', label: 'WORDS',
    score: t.wordGoal > 0 ? round(clamp01(ctx.masteredWords / t.wordGoal) * 100) : null,
    value: `${ctx.masteredWords}/${t.wordGoal}`,
    hint: 'Master words with flashcard practice',
    trend: null,
  });

  // Sleep
  const anyHealth = Object.keys(s.health).length > 0;
  const sleep = windowAvg(s, today, d =>
    s.health[d]?.sleepH === undefined ? null : clamp01(s.health[d].sleepH! / Math.max(1, t.sleepHours)));
  const lastSleep = s.health[today]?.sleepH;
  out.push({
    id: 'sleep', module: 'sleep', label: 'SLEEP',
    score: sleep === null ? null : round(sleep * 100),
    value: lastSleep !== undefined ? `${lastSleep}h` : `goal ${t.sleepHours}h`,
    hint: `Sleep ${t.sleepHours}h a night`,
    trend: null,
  });

  // Exercises — each one you added is a daily to-do; rolling 7 days, partial credit for part of a goal
  const acts = s.activities;
  const doneToday = acts.filter(x => activityRatio(s, x, today) >= 1).length;
  const move = acts.length ? windowAvg(s, today, d => {
    const r = acts.reduce((n, x) => n + activityRatio(s, x, d), 0) / acts.length;
    return d === today && r === 0 ? null : r;
  }) : null;
  out.push({
    id: 'move', module: 'move', label: 'MOVE',
    score: move === null ? null : round(move * 100),
    value: acts.length ? `${doneToday}/${acts.length} today` : 'none yet',
    hint: acts.length ? 'Do each of your exercises every day' : 'Add the exercises you want to do daily',
    trend: null,
  });

  // Alcohol (standard drinks, last 7 days; unlogged days are alcohol-free)
  const days7 = eachDay(addDays(today, -6), today);
  const drinks7 = days7.reduce((n, d) => n + (s.health[d]?.alcohol ?? 0), 0);
  const heavy = days7.filter(d => (s.health[d]?.alcohol ?? 0) >= HEAVY_DAY_DRINKS).length;
  out.push({
    id: 'alcohol', module: 'alcohol', label: 'ALCOHOL',
    score: anyHealth ? alcoholScore(drinks7, t.alcoholMaxWeek, heavy) : null,
    value: `${fmt1(drinks7)}/${t.alcoholMaxWeek} wk`,
    hint: `Stay under ${t.alcoholMaxWeek} standard drinks a week, none in one sitting above ${HEAVY_DAY_DRINKS - 1}`,
    trend: null,
  });

  // Budget
  const spent = spentOn(s, monthOf(today));
  out.push({
    id: 'budget', module: 'spending', label: 'BUDGET',
    score: t.monthlyBudget ? budgetScore(spent, t.monthlyBudget, today) : null,
    value: t.monthlyBudget ? `${fmtShort(spent)}/${fmtShort(t.monthlyBudget)}` : 'set budget',
    hint: 'Stay under your monthly pace',
    trend: null,
  });

  // Savings
  const saved = savedTotal(s);
  out.push({
    id: 'savings', module: 'savings', label: 'SAVINGS',
    score: t.savingsGoal ? round(clamp01(saved / t.savingsGoal) * 100) : null,
    value: t.savingsGoal ? `${fmtShort(saved)}/${fmtShort(t.savingsGoal)}` : 'set goal',
    hint: 'Move money into savings',
    trend: null,
  });

  // Dog walks
  const hasDogs = s.dogs.length > 0;
  const walkAvg = hasDogs
    ? windowAvg(s, today, d => {
        if (!s.dogLogs.some(l => l.day === d && l.kind === 'walk')) return null;
        return s.dogs.reduce((n, g) => n + clamp01(dogWalks(s, g.id, d) / Math.max(1, t.dogWalksPerDay)), 0) / s.dogs.length;
      })
    : null;
  const walksToday = s.dogs.reduce((n, g) => n + dogWalks(s, g.id, today), 0);
  out.push({
    id: 'walks', module: 'dogs', label: 'WALKS',
    score: walkAvg === null ? null : round(walkAvg * 100),
    value: hasDogs ? `${walksToday}/${t.dogWalksPerDay * s.dogs.length} today` : 'add a dog',
    hint: `${t.dogWalksPerDay} walks per dog per day`,
    trend: null,
  });

  // Dog care — share of reminders not overdue
  const total = s.reminders.length;
  const overdue = s.reminders.filter(r => r.due < today).length;
  out.push({
    id: 'care', module: 'dogs', label: 'CARE',
    score: total ? round(((total - overdue) / total) * 100) : null,
    value: total ? (overdue ? `${overdue} overdue` : 'on track') : 'add reminder',
    hint: 'Keep vet, meds and vaccines on time',
    trend: null,
  });

  return out;
}

// ── Where modules live ──────────────────────────────────────────────────────
export interface ModuleView {
  id: string;
  kind: BuiltinModule | 'tracker';
  defaultTitle: string;
  title: string;
  emoji: string;
  attr: AttrId;
  order: number;
  hidden: boolean;
}

export function allModules(s: LifeState): ModuleView[] {
  const out: ModuleView[] = BUILTIN_MODULES.map((m, i) => {
    const c = s.layout[m.id] ?? {};
    return {
      id: m.id, kind: m.id, defaultTitle: m.title, title: c.title?.trim() || m.title, emoji: m.emoji,
      attr: isAttrId(c.attr) ? c.attr : m.attr, order: typeof c.order === 'number' ? c.order : i * 10, hidden: !!c.hidden,
    };
  });
  s.trackers.forEach((t, i) => {
    const c = s.layout[t.id] ?? {};
    out.push({
      id: t.id, kind: 'tracker', defaultTitle: t.name, title: c.title?.trim() || t.name, emoji: t.emoji,
      attr: isAttrId(c.attr) ? c.attr : 'creativity', order: typeof c.order === 'number' ? c.order : 1000 + i * 10, hidden: !!c.hidden,
    });
  });
  return out;
}

export function modulesIn(s: LifeState, attr: AttrId, includeHidden = false): ModuleView[] {
  return allModules(s).filter(m => m.attr === attr && (includeHidden || !m.hidden)).sort((a, b) => a.order - b.order);
}

export function moduleAttr(s: LifeState, id: string): AttrId {
  return allModules(s).find(m => m.id === id)?.attr ?? 'strength';
}
const moduleVisible = (s: LifeState, id: string) => !s.layout[id]?.hidden;

// Moving appends to the end of the new attribute.
export function moveToAttr(s: LifeState, id: string, attr: AttrId): Record<string, ModuleCfg> {
  const last = Math.max(-10, ...modulesIn(s, attr, true).filter(m => m.id !== id).map(m => m.order));
  return { ...s.layout, [id]: { ...s.layout[id], attr, order: last + 10 } };
}

// Swap with the neighbour above (-1) or below (+1) and renumber the attribute.
export function reorderModule(s: LifeState, id: string, dir: -1 | 1): Record<string, ModuleCfg> {
  const m = allModules(s).find(x => x.id === id);
  if (!m) return s.layout;
  const list = modulesIn(s, m.attr, true);
  const i = list.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return s.layout;
  [list[i], list[j]] = [list[j], list[i]];
  const next = { ...s.layout };
  list.forEach((x, k) => { next[x.id] = { ...next[x.id], attr: m.attr, order: k * 10 }; });
  return next;
}

// ── Trackers you define yourself ────────────────────────────────────────────
export function trackerStatAt(s: LifeState, tr: Tracker, today: string): Stat {
  const logged = Object.keys(tr.log).length > 0;
  const cmp = tr.direction === 'atLeast' ? 'At least' : 'No more than';
  const hint = `${cmp} ${fmt1(tr.target)} ${tr.unit} ${tr.period === 'week' ? 'a week' : 'a day'}`.replace(/\s+/g, ' ');
  const base = { id: `t:${tr.id}`, module: tr.id, label: tr.name.toUpperCase().slice(0, 14), hint, trend: null as number | null };
  const target = Math.max(0.0001, tr.target);
  if (tr.createdDay > today) return { ...base, score: null, value: '–' };

  if (tr.period === 'week') {
    const sum = eachDay(addDays(today, -6), today).reduce((n, d) => n + (tr.log[d] ?? 0), 0);
    const tracked = Math.max(1, Math.min(7, daysBetween(tr.createdDay, today) + 1));
    const allow = target * tracked / 7;
    const score = !logged ? null
      : tr.direction === 'atLeast' ? round(clamp01(sum / allow) * 100)
      : sum <= allow ? 100 : round(clamp01(1 - (sum - allow) / allow) * 100);
    return { ...base, score, value: `${fmt1(sum)}/${fmt1(tr.target)} ${tr.unit}`.trim() };
  }
  const avg = windowAvg(s, today, d => {
    const v = tr.log[d];
    if (tr.direction === 'atLeast') return v === undefined ? null : clamp01(v / target);
    return v === undefined ? 1 : v <= tr.target ? 1 : clamp01(1 - (v - tr.target) / target);
  }, tr.createdDay);
  return { ...base, score: !logged || avg === null ? null : round(avg * 100), value: `${fmt1(tr.log[today] ?? 0)}/${fmt1(tr.target)} ${tr.unit}`.trim() };
}

// Every stat: the built-in ones plus one per tracker, each with its week-on-week trend.
export function allStats(s: LifeState, ctx: Ctx): Stat[] {
  const out = computeStats(s, ctx);
  const weekAgo = addDays(ctx.today, -7);
  for (const tr of s.trackers) {
    const now = trackerStatAt(s, tr, ctx.today);
    const before = weekAgo >= tr.createdDay ? trackerStatAt(s, tr, weekAgo) : null;
    out.push(now.score !== null && before?.score != null ? { ...now, trend: now.score - before.score } : now);
  }
  return out;
}

// ── Daily tasks & quests ────────────────────────────────────────────────────
export interface Quest {
  id: string;
  attr: AttrId;
  module: string | null;         // where tapping it should lead (null for your own tasks)
  title: string;
  progress: string;
  done: boolean;
  taskId?: string;               // set for your own daily tasks (tick-able)
}

export const dailyMoveTarget = (t: Targets) => Math.max(5, Math.round(t.workoutMinPerWeek / 5 / 5) * 5);

export function questsForDay(s: LifeState, day: string): Quest[] {
  const t = s.targets;
  const h = s.health[day] ?? {};
  const mods = new Map(allModules(s).map(m => [m.id, m]));
  const q: Quest[] = [];
  const add = (module: string, rest: Omit<Quest, 'attr' | 'module'>) => {
    const m = mods.get(module);
    if (m && !m.hidden) q.push({ ...rest, attr: m.attr, module });
  };

  const xp = s.thaiXp[day] ?? 0;
  add('thai', { id: 'thai', title: `Earn ${t.thaiXpPerDay} Thai XP`, progress: `${xp}/${t.thaiXpPerDay}`, done: xp >= t.thaiXpPerDay });
  add('sleep', { id: 'sleep', title: 'Log last night’s sleep', progress: h.sleepH !== undefined ? `${h.sleepH}h` : '–', done: h.sleepH !== undefined });
  for (const a of s.activities) {
    const v = h.byType?.[a.id] ?? 0;
    add('move', { id: `act:${a.id}`, title: `${a.emoji} ${a.name}${a.goal ? ` ${a.goal} ${a.unit === 'reps' ? 'reps' : 'min'}` : ''}`,
      progress: a.goal ? `${v}/${a.goal}` : v ? `${v}` : '–', done: activityRatio(s, a, day) >= 1 });
  }
  const logged = s.money.some(e => e.day === day) || !!s.noSpend[day];
  add('spending', { id: 'money', title: 'Log spending (or mark a no-spend day)', progress: logged ? '✓' : '–', done: logged });

  if (s.dogs.length) {
    const walks = s.dogs.reduce((n, g) => n + dogWalks(s, g.id, day), 0);
    add('dogs', { id: 'walks', title: s.dogs.length > 1 ? 'Walk the dogs' : `Walk ${s.dogs[0].name}`, progress: `${walks}/${t.dogWalksPerDay * s.dogs.length}`,
      done: s.dogs.every(g => dogWalks(s, g.id, day) >= t.dogWalksPerDay) });
    const meals = s.dogs.reduce((n, g) => n + dogMeals(s, g.id, day), 0);
    add('dogs', { id: 'meals', title: 'Feed the dogs', progress: `${meals}/${t.dogMealsPerDay * s.dogs.length}`,
      done: s.dogs.every(g => dogMeals(s, g.id, day) >= t.dogMealsPerDay) });
  }
  // A tracker with a daily "at least" target is a quest too.
  for (const tr of s.trackers) {
    if (tr.period !== 'day' || tr.direction !== 'atLeast' || tr.createdDay > day) continue;
    const v = tr.log[day] ?? 0;
    add(tr.id, { id: `t:${tr.id}`, title: `${tr.name}: ${fmt1(tr.target)} ${tr.unit}`.trim(), progress: `${fmt1(v)}/${fmt1(tr.target)}`, done: v >= tr.target });
  }
  // Your own daily tasks.
  for (const k of s.tasks) {
    if (!taskActiveOn(k, day)) continue;
    const isDone = k.done.includes(day);
    q.push({ id: `task:${k.id}`, attr: k.attr, module: null, title: k.title, progress: isDone ? '✓' : '–', done: isDone, taskId: k.id });
  }
  return q;
}

// The order things are done in through a day: morning body, dogs, your own tasks,
// numbers, study, and money last. Stable within each step.
export function questRank(q: Quest): number {
  const id = q.id;
  if (id === 'sleep') return 10;
  if (id.startsWith('act:')) return 20;
  if (id === 'walks') return 30;
  if (id === 'meals') return 35;
  if (id.startsWith('task:')) return 50;
  if (id.startsWith('t:')) return 60;
  if (id === 'thai') return 70;
  if (id === 'money') return 90;
  return 80;
}
export const orderedQuests = (qs: Quest[]) => qs.map((q, i) => [q, i] as const).sort((a, b) => questRank(a[0]) - questRank(b[0]) || a[1] - b[1]).map(x => x[0]);

// A day "counts" for the streak when at least half its quests are done.
export function dayCounts(s: LifeState, day: string): boolean {
  const q = questsForDay(s, day);
  return q.length > 0 && q.filter(x => x.done).length / q.length >= 0.5;
}

export function streak(s: LifeState, today: string): number {
  let d = dayCounts(s, today) ? today : addDays(today, -1);   // today isn't over yet
  let n = 0;
  while (d >= s.createdDay && dayCounts(s, d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}

// How consistently you ticked your own tasks in an attribute over the 7 days to `asOf`.
export function tasksScoreAt(s: LifeState, attr: AttrId, asOf: string): number | null {
  const mine = s.tasks.filter(k => k.attr === attr);
  if (!mine.length) return null;
  const start = addDays(asOf, -6) > s.createdDay ? addDays(asOf, -6) : s.createdDay;
  let sum = 0, n = 0;
  for (const d of eachDay(start, asOf)) {
    const exist = mine.filter(k => taskActiveOn(k, d));
    if (!exist.length) continue;
    const done = exist.filter(k => k.done.includes(d)).length;
    if (d === asOf && done === 0) continue;          // today only counts once you've started
    sum += done / exist.length; n++;
  }
  return n ? round((sum / n) * 100) : null;
}

// ── Levels ──────────────────────────────────────────────────────────────────
// Each level costs 30% more XP than the one before: level 2 at 100 XP, level 3
// at 230, level 5 at 619, level 10 at 2,619 … so early progress is quick and
// the high levels mean something. Overall level uses the same curve at 4×.
export const LEVEL_BASE_XP = 100;
export const LEVEL_GROWTH = 1.3;
const levelCost = (level: number, base: number) => Math.round(base * Math.pow(LEVEL_GROWTH, level - 1));
function curve(xp: number, base: number) {
  let level = 1, floor = 0, cost = levelCost(1, base);
  const x = Math.max(0, xp);
  while (x >= floor + cost && level < 200) { floor += cost; level++; cost = levelCost(level, base); }
  return { level, floor, cost, pct: (x - floor) / cost };
}
export const levelOf = (xp: number) => curve(xp, LEVEL_BASE_XP).level;
export const levelProgress = (xp: number) => curve(xp, LEVEL_BASE_XP).pct;
export const xpForLevel = (level: number, base = LEVEL_BASE_XP) => { let t = 0; for (let l = 1; l < level; l++) t += levelCost(l, base); return t; };
export const overallLevel = (total: number) => curve(total, LEVEL_BASE_XP * 4).level;
export const overallProgress = (total: number) => curve(total, LEVEL_BASE_XP * 4).pct;

// ── The seven attributes, scored ────────────────────────────────────────────
export interface AttrSummary {
  attr: AttrDef;
  modules: ModuleView[];          // visible ones, in order
  stats: Stat[];                  // scored stats of those modules
  score: number | null;           // average of its stats and its task consistency
  trend: number | null;           // vs the 7 days before (average of the available trends)
  tasks: { done: number; total: number };   // today's quests in this attribute
  xp: number;                     // earned minus decay, never below 0
  earned: number;
  decay: number;                  // XP lost to missed days in the last 30
  missed: number;                 // number of missed days behind that
  idleDays: number;               // days in a row with nothing done here, up to yesterday
  level: number;
  levelPct: number;
}

// ── Decay: neglect costs XP ────────────────────────────────────────────────
// Once you have used an attribute, every day (up to yesterday) on which you do
// nothing in it — no task ticked, nothing logged in its sections — costs XP.
// A run of misses costs more each day (5, 10, 15 … capped at 30), looking back
// 30 days, so old misses fade and doing something today stops the bleeding.
export const DECAY_BASE = 5;
export const DECAY_MAX_STEP = 6;
export const DECAY_WINDOW = 30;

// Every day on which something was done in this attribute.
export function activeDays(s: LifeState, attr: AttrId): Set<string> {
  const out = new Set<string>();
  const mods = allModules(s).filter(m => m.attr === attr && !m.hidden);
  const ids = new Set(mods.map(m => m.id));
  if (ids.has('thai')) for (const [d, v] of Object.entries(s.thaiXp)) if (v > 0) out.add(d);
  for (const [d, h] of Object.entries(s.health)) {
    if (ids.has('sleep') && h.sleepH !== undefined) out.add(d);
    if (ids.has('move') && ((h.workoutMin ?? 0) > 0 || Object.values(h.byType ?? {}).some(v => v > 0))) out.add(d);
    if (ids.has('weight') && h.weightKg !== undefined) out.add(d);
    if (ids.has('mood') && h.mood !== undefined) out.add(d);
  }
  if (ids.has('spending')) { for (const e of s.money) if (e.kind !== 'saving') out.add(e.day); for (const d of Object.keys(s.noSpend)) out.add(d); }
  if (ids.has('savings')) for (const e of s.money) if (e.kind === 'saving') out.add(e.day);
  if (ids.has('dogs')) for (const l of s.dogLogs) out.add(l.day);
  for (const t of s.trackers) if (ids.has(t.id)) for (const [d, v] of Object.entries(t.log)) if (v > 0) out.add(d);
  for (const t of s.tasks) if (t.attr === attr) for (const d of t.done) out.add(d);
  return out;
}

export function attrDecay(s: LifeState, attr: AttrId, today: string): { decay: number; missed: number; idleDays: number } {
  const act = activeDays(s, attr);
  let first: string | null = null;
  for (const d of act) if (d <= today && (first === null || d < first)) first = d;
  if (first === null) return { decay: 0, missed: 0, idleDays: 0 };
  const yesterday = addDays(today, -1);
  const from = addDays(first, 1) > addDays(yesterday, -(DECAY_WINDOW - 1)) ? addDays(first, 1) : addDays(yesterday, -(DECAY_WINDOW - 1));
  let run = 0, decay = 0, missed = 0;
  if (from <= yesterday) {
    for (const d of eachDay(from, yesterday)) {
      if (act.has(d)) run = 0;
      else { run++; missed++; decay += DECAY_BASE * Math.min(run, DECAY_MAX_STEP); }
    }
  }
  // consecutive idle days ending yesterday (for the warning text)
  let idle = 0;
  if (!act.has(today)) for (let d = yesterday; d > first && !act.has(d); d = addDays(d, -1)) idle++;
  return { decay, missed, idleDays: idle };
}

export const moduleXp = (s: LifeState, ctx: Ctx, id: string) => (id === 'thai' ? ctx.thaiXpTotal : s.xp[id] ?? 0);

export function attrSummaries(s: LifeState, ctx: Ctx, stats?: Stat[], quests?: Quest[]): AttrSummary[] {
  const all = stats ?? allStats(s, ctx);
  const qs = quests ?? questsForDay(s, ctx.today);
  const mods = allModules(s);
  const weekAgo = addDays(ctx.today, -7);
  return ATTRS.map(attr => {
    const inAttr = mods.filter(m => m.attr === attr.id).sort((a, b) => a.order - b.order);
    const visible = inAttr.filter(m => !m.hidden);
    const ids = new Set(visible.map(m => m.id));
    const mine = all.filter(x => ids.has(x.module));
    const scores = mine.map(x => x.score).filter((v): v is number => v !== null);
    const ts = tasksScoreAt(s, attr.id, ctx.today);
    if (ts !== null) scores.push(ts);
    const trends = mine.map(x => x.trend).filter((v): v is number => v !== null);
    if (ts !== null && weekAgo >= s.createdDay) {
      const before = tasksScoreAt(s, attr.id, weekAgo);
      if (before !== null) trends.push(ts - before);
    }
    let xp = inAttr.reduce((n, m) => n + moduleXp(s, ctx, m.id), 0) + (s.xp[`task:${attr.id}`] ?? 0);
    const mineQ = qs.filter(x => x.attr === attr.id);
    const dc = attrDecay(s, attr.id, ctx.today);
    const earned = xp;
    xp = Math.max(0, earned - dc.decay);
    return {
      attr, modules: visible, stats: mine,
      score: scores.length ? round(scores.reduce((n, v) => n + v, 0) / scores.length) : null,
      trend: trends.length ? round(trends.reduce((n, v) => n + v, 0) / trends.length) : null,
      tasks: { done: mineQ.filter(x => x.done).length, total: mineQ.length },
      xp, earned, decay: dc.decay, missed: dc.missed, idleDays: dc.idleDays, level: levelOf(xp), levelPct: levelProgress(xp),
    };
  });
}

export function overallScore(attrs: AttrSummary[]): number | null {
  const scored = attrs.filter(x => x.score !== null);
  if (!scored.length) return null;
  return round(scored.reduce((n, x) => n + x.score!, 0) / scored.length);
}

// ── Reminders ───────────────────────────────────────────────────────────────
export function nextDue(r: Reminder, today: string): string | null {
  if (!r.everyDays) return null;
  const from = r.due < today ? today : r.due;      // late → count from today
  return addDays(from, r.everyDays);
}

export function dueLabel(due: string, today: string): string {
  const n = daysBetween(today, due);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} overdue`;
  if (n === 0) return 'due today';
  if (n === 1) return 'due tomorrow';
  return `in ${n} days`;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ── Dog records ─────────────────────────────────────────────────────────────
export type DocStatus = { level: 'none' | 'ok' | 'soon' | 'expired'; days: number | null };

// How close a record's due date is: vaccines and vet follow-ups get 30 days' notice, other papers 60.
export function docStatus(d: Pick<DocItem, 'kind' | 'expires'>, today: string): DocStatus {
  if (!d.expires || !isValidDay(d.expires)) return { level: 'none', days: null };
  const days = daysBetween(today, d.expires);
  const window = d.kind === 'vaccine' || d.kind === 'medical' ? 30 : 60;
  return { level: days < 0 ? 'expired' : days <= window ? 'soon' : 'ok', days };
}

export function docNotices(s: LifeState, today: string): { id: string; text: string; level: 'soon' | 'expired'; owner: string }[] {
  const out: { id: string; text: string; level: 'soon' | 'expired'; owner: string }[] = [];
  for (const d of s.docs) {
    const st = docStatus(d, today);
    if (st.level !== 'soon' && st.level !== 'expired') continue;
    const dog = s.dogs.find(g => g.id === d.owner);
    if (!dog) continue;
    out.push({
      id: d.id, owner: d.owner, level: st.level,
      text: st.level === 'expired'
        ? `${d.title} (${dog.name}) was due ${-st.days!} day${st.days === -1 ? '' : 's'} ago`
        : `${d.title} (${dog.name}) due ${st.days === 0 ? 'today' : `in ${st.days} day${st.days === 1 ? '' : 's'}`}`,
    });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'expired' ? -1 : 1));
}
