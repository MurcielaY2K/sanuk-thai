// Pure logic for the personal dashboard: data shapes, defaults, dates, stat
// scores, daily quests, streaks and levels. No storage and no React in here,
// so it can be unit-tested on its own (scripts/test-life.mjs).

export type Domain = 'language' | 'health' | 'money' | 'dogs';
export const DOMAINS: Domain[] = ['language', 'health', 'money', 'dogs'];

export const DOMAIN_META: Record<Domain, { label: string; emoji: string; color: string; dark: string }> = {
  language: { label: 'Thai',   emoji: '🪷', color: '#8f7be8', dark: '#6f57d4' },
  health:   { label: 'Health', emoji: '💪', color: '#3f9d58', dark: '#2c7a41' },
  money:    { label: 'Money',  emoji: '💰', color: '#dfa300', dark: '#b88600' },
  dogs:     { label: 'Dogs',   emoji: '🐕', color: '#3f8fd4', dark: '#2a6faa' },
};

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
  workoutMin?: number;
  alcohol?: number;            // standard drinks (10 g pure alcohol each); a day with none logged counts as alcohol-free
  weightKg?: number;
  mood?: number;               // 1–5
}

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

// Pictures and papers: the file itself is kept in the image store (id → data
// URL); this is the searchable record. owner is 'me' or a dog's id.
export type DocKind =
  | 'passport' | 'visa' | 'licence' | 'id' | 'insurance'
  | 'vaccine' | 'medical' | 'pedigree' | 'other';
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
  thaiXp: Record<string, number>;          // Thai XP earned per day
  xp: Record<Exclude<Domain, 'language'>, number>;   // language XP is the Thai lesson XP itself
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
    thaiXp: {},
    xp: { health: 0, money: 0, dogs: 0 },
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

export type StatId = 'lessons' | 'words' | 'sleep' | 'move' | 'alcohol' | 'budget' | 'savings' | 'walks' | 'care';

export interface Stat {
  id: StatId;
  domain: Domain;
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
function windowAvg(s: LifeState, today: string, ratio: (day: string) => number | null): number | null {
  const startDay = addDays(today, -6) > s.createdDay ? addDays(today, -6) : s.createdDay;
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

const dogWalks = (s: LifeState, dogId: string, day: string) =>
  s.dogLogs.filter(l => l.dogId === dogId && l.day === day && l.kind === 'walk').length;
const dogMeals = (s: LifeState, dogId: string, day: string) =>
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

function computeStatsAt(s: LifeState, ctx: Ctx): Stat[] {
  const { today } = ctx;
  const t = s.targets;
  const out: Stat[] = [];

  // Thai study consistency
  const lessons = windowAvg(s, today, d =>
    s.thaiXp[d] === undefined ? null : clamp01(s.thaiXp[d] / Math.max(1, t.thaiXpPerDay)));
  out.push({
    id: 'lessons', domain: 'language', label: 'LESSONS',
    score: lessons === null ? null : round(lessons * 100),
    value: `${s.thaiXp[today] ?? 0}/${t.thaiXpPerDay} xp`,
    hint: `Earn ${t.thaiXpPerDay} Thai XP a day`,
    trend: null,
  });

  // Vocabulary mastery
  out.push({
    id: 'words', domain: 'language', label: 'WORDS',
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
    id: 'sleep', domain: 'health', label: 'SLEEP',
    score: sleep === null ? null : round(sleep * 100),
    value: lastSleep !== undefined ? `${lastSleep}h` : `goal ${t.sleepHours}h`,
    hint: `Sleep ${t.sleepHours}h a night`,
    trend: null,
  });

  // Movement — rolling 7 days against the weekly target, prorated while new
  const tracked = Math.min(7, daysBetween(s.createdDay, today) + 1);
  const weekMin = eachDay(addDays(today, -6), today).reduce((n, d) => n + (s.health[d]?.workoutMin ?? 0), 0);
  const moveTarget = Math.max(1, t.workoutMinPerWeek * tracked / 7);
  out.push({
    id: 'move', domain: 'health', label: 'MOVE',
    score: anyHealth ? round(clamp01(weekMin / moveTarget) * 100) : null,
    value: `${weekMin}/${t.workoutMinPerWeek}m`,
    hint: `${t.workoutMinPerWeek} active minutes a week`,
    trend: null,
  });

  // Alcohol (standard drinks, last 7 days; unlogged days are alcohol-free)
  const days7 = eachDay(addDays(today, -6), today);
  const drinks7 = days7.reduce((n, d) => n + (s.health[d]?.alcohol ?? 0), 0);
  const heavy = days7.filter(d => (s.health[d]?.alcohol ?? 0) >= HEAVY_DAY_DRINKS).length;
  out.push({
    id: 'alcohol', domain: 'health', label: 'ALCOHOL',
    score: anyHealth ? alcoholScore(drinks7, t.alcoholMaxWeek, heavy) : null,
    value: `${fmt1(drinks7)}/${t.alcoholMaxWeek} wk`,
    hint: `Stay under ${t.alcoholMaxWeek} standard drinks a week, none in one sitting above ${HEAVY_DAY_DRINKS - 1}`,
    trend: null,
  });

  // Budget
  const spent = spentOn(s, monthOf(today));
  out.push({
    id: 'budget', domain: 'money', label: 'BUDGET',
    score: t.monthlyBudget ? budgetScore(spent, t.monthlyBudget, today) : null,
    value: t.monthlyBudget ? `${fmtShort(spent)}/${fmtShort(t.monthlyBudget)}` : 'set budget',
    hint: 'Stay under your monthly pace',
    trend: null,
  });

  // Savings
  const saved = savedTotal(s);
  out.push({
    id: 'savings', domain: 'money', label: 'SAVINGS',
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
    id: 'walks', domain: 'dogs', label: 'WALKS',
    score: walkAvg === null ? null : round(walkAvg * 100),
    value: hasDogs ? `${walksToday}/${t.dogWalksPerDay * s.dogs.length} today` : 'add a dog',
    hint: `${t.dogWalksPerDay} walks per dog per day`,
    trend: null,
  });

  // Dog care — share of reminders not overdue
  const total = s.reminders.length;
  const overdue = s.reminders.filter(r => r.due < today).length;
  out.push({
    id: 'care', domain: 'dogs', label: 'CARE',
    score: total ? round(((total - overdue) / total) * 100) : null,
    value: total ? (overdue ? `${overdue} overdue` : 'on track') : 'add reminder',
    hint: 'Keep vet, meds and vaccines on time',
    trend: null,
  });

  return out;
}

// ── Daily quests ────────────────────────────────────────────────────────────
export type TabTarget = 'thai' | 'health' | 'money' | 'dogs';

export interface Quest {
  id: string;
  domain: Domain;
  title: string;
  progress: string;
  done: boolean;
  go: TabTarget;
}

export const dailyMoveTarget = (t: Targets) => Math.max(5, Math.round(t.workoutMinPerWeek / 5 / 5) * 5);

export function questsForDay(s: LifeState, day: string): Quest[] {
  const t = s.targets;
  const h = s.health[day] ?? {};
  const q: Quest[] = [];

  const xp = s.thaiXp[day] ?? 0;
  q.push({ id: 'thai', domain: 'language', title: `Earn ${t.thaiXpPerDay} Thai XP`, progress: `${xp}/${t.thaiXpPerDay}`, done: xp >= t.thaiXpPerDay, go: 'thai' });

  q.push({ id: 'sleep', domain: 'health', title: 'Log last night’s sleep', progress: h.sleepH !== undefined ? `${h.sleepH}h` : '–', done: h.sleepH !== undefined, go: 'health' });
  const mv = dailyMoveTarget(t);
  q.push({ id: 'move', domain: 'health', title: `Move ${mv} minutes`, progress: `${h.workoutMin ?? 0}/${mv}`, done: (h.workoutMin ?? 0) >= mv, go: 'health' });

  const logged = s.money.some(e => e.day === day) || !!s.noSpend[day];
  q.push({ id: 'money', domain: 'money', title: 'Log spending (or mark a no-spend day)', progress: logged ? '✓' : '–', done: logged, go: 'money' });

  if (s.dogs.length) {
    const walks = s.dogs.reduce((n, g) => n + dogWalks(s, g.id, day), 0);
    const wNeed = t.dogWalksPerDay * s.dogs.length;
    q.push({ id: 'walks', domain: 'dogs', title: s.dogs.length > 1 ? 'Walk the dogs' : `Walk ${s.dogs[0].name}`, progress: `${walks}/${wNeed}`,
      done: s.dogs.every(g => dogWalks(s, g.id, day) >= t.dogWalksPerDay), go: 'dogs' });
    const meals = s.dogs.reduce((n, g) => n + dogMeals(s, g.id, day), 0);
    const mNeed = t.dogMealsPerDay * s.dogs.length;
    q.push({ id: 'meals', domain: 'dogs', title: 'Feed the dogs', progress: `${meals}/${mNeed}`,
      done: s.dogs.every(g => dogMeals(s, g.id, day) >= t.dogMealsPerDay), go: 'dogs' });
  }
  return q;
}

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

// ── Levels ──────────────────────────────────────────────────────────────────
export const XP_PER_LEVEL = 100;
export const levelOf = (xp: number) => Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1;
export const levelProgress = (xp: number) => (Math.max(0, xp) % XP_PER_LEVEL) / XP_PER_LEVEL;

export function domainXp(s: LifeState, ctx: Ctx): Record<Domain, number> {
  return { language: ctx.thaiXpTotal, health: s.xp.health, money: s.xp.money, dogs: s.xp.dogs };
}

// Overall level grows slower than any single domain: 400 XP per level.
export const overallLevel = (total: number) => Math.floor(Math.max(0, total) / 400) + 1;
export const overallProgress = (total: number) => (Math.max(0, total) % 400) / 400;

export function overallScore(stats: Stat[]): number | null {
  const scored = stats.filter(x => x.score !== null);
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

// ── Documents ───────────────────────────────────────────────────────────────
export type DocStatus = { level: 'none' | 'ok' | 'soon' | 'expired'; days: number | null };

// How close a document's expiry is. Passports and visas get 180 days' notice
// (many countries want 6 months' validity), other papers 60, dog vaccines 30.
export function docStatus(d: Pick<DocItem, 'kind' | 'expires'>, today: string): DocStatus {
  if (!d.expires || !isValidDay(d.expires)) return { level: 'none', days: null };
  const days = daysBetween(today, d.expires);
  const window = d.kind === 'passport' || d.kind === 'visa' ? 180 : d.kind === 'vaccine' || d.kind === 'medical' ? 30 : 60;
  return { level: days < 0 ? 'expired' : days <= window ? 'soon' : 'ok', days };
}

export function docNotices(s: LifeState, today: string): { id: string; text: string; level: 'soon' | 'expired'; owner: string }[] {
  const out: { id: string; text: string; level: 'soon' | 'expired'; owner: string }[] = [];
  for (const d of s.docs) {
    const st = docStatus(d, today);
    if (st.level !== 'soon' && st.level !== 'expired') continue;
    const who = d.owner === 'me' ? '' : ` (${s.dogs.find(g => g.id === d.owner)?.name ?? 'dog'})`;
    const verb = d.owner !== 'me' && (d.kind === 'vaccine' || d.kind === 'medical') ? 'due' : 'expires';
    out.push({
      id: d.id, owner: d.owner, level: st.level,
      text: st.level === 'expired'
        ? `${d.title}${who} ${verb === 'due' ? 'was due' : 'expired'} ${-st.days!} day${st.days === -1 ? '' : 's'} ago`
        : `${d.title}${who} ${verb} ${st.days === 0 ? 'today' : `in ${st.days} day${st.days === 1 ? '' : 's'}`}`,
    });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'expired' ? -1 : 1));
}
