#!/usr/bin/env node
// Unit tests for lib/life.ts (pure logic). Run: node scripts/test-life.mjs
import { loadTsModule } from './lib/load-ts.mjs';
import assert from 'node:assert/strict';

const L = await loadTsModule(new URL('../lib/life.ts', import.meta.url).pathname);
let n = 0;
const t = (name, fn) => { fn(); n++; };

t('dates', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(L.daysBetween('2026-12-01', '2026-12-12'), 11);
  assert.equal(L.daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.ok(L.isValidDay('2026-02-28')); assert.ok(!L.isValidDay('2026-02-31')); assert.ok(!L.isValidDay('26-1-1'));
  assert.equal(L.daysInMonth('2026-02-10'), 28); assert.equal(L.daysInMonth('2028-02-10'), 29);
  assert.deepEqual(L.eachDay('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

t('budget score follows the monthly pace', () => {
  assert.equal(L.budgetScore(0, 30000, '2026-12-15'), 100);
  assert.equal(L.budgetScore(14500, 30000, '2026-12-15'), 100);          // allowed so far = 30000×15/31 = 14516
  assert.equal(L.budgetScore(15000, 30000, '2026-12-15'), 97);           // just over pace → small dip
  assert.ok(L.budgetScore(16000, 30000, '2026-12-15') < 100);
  assert.equal(L.budgetScore(31000, 30000, '2026-12-31'), 67);           // 3% over at month end → fades
  assert.equal(L.budgetScore(33000, 30000, '2026-12-31'), 0);            // 10% over → nothing
  assert.equal(L.budgetScore(30000, 30000, '2026-12-31'), 100);
  assert.equal(L.budgetScore(20000, 30000, '2026-12-15'), 65);           // 1 − (20000−14516)/(30000−14516)
});

t('new user: nothing to judge yet, no punishment', () => {
  const s = L.emptyState('2026-12-12');
  const stats = L.computeStats(s, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 });
  assert.equal(stats.length, 9);
  for (const id of ['lessons', 'sleep', 'move', 'alcohol', 'budget', 'savings', 'walks', 'care']) {
    assert.equal(stats.find(x => x.id === id).score, null, id);
  }
  assert.equal(stats.find(x => x.id === 'words').score, 0);
  assert.equal(L.overallScore(stats), 0);
});

t('sleep: past unlogged days count as zero, today only when logged', () => {
  const s = L.emptyState('2026-12-10');
  s.health['2026-12-10'] = { sleepH: 7.5 };
  s.health['2026-12-11'] = { sleepH: 7.5 };
  let sleep = L.computeStats(s, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'sleep');
  assert.equal(sleep.score, 100);                                    // today unlogged → ignored
  s.health['2026-12-12'] = { sleepH: 3.75 };
  sleep = L.computeStats(s, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'sleep');
  assert.equal(sleep.score, 83);                                     // (1+1+.5)/3
  const s2 = L.emptyState('2026-12-05'); s2.health['2026-12-06'] = { sleepH: 7.5 };
  sleep = L.computeStats(s2, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'sleep');
  assert.equal(sleep.score, 17);                                     // window 12-06..12-11 (today unlogged): 1 good day of 6
  const s3 = L.emptyState('2026-12-05'); s3.health['2026-12-05'] = { sleepH: 7.5 };
  sleep = L.computeStats(s3, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'sleep');
  assert.equal(sleep.score, 0);                                      // a good night 7 days ago has aged out of the window
});

t('exercises: each one added is a daily to-do, rolling 7 days', () => {
  const ctx = { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 };
  const none = L.emptyState('2026-12-12');
  assert.equal(L.computeStats(none, ctx).find(x => x.id === 'move').score, null, 'no exercises added = nothing to judge');
  const s = L.emptyState('2026-12-10');
  s.activities = [{ id: 'pu', name: 'Push-ups', emoji: '💪', unit: 'reps', goal: 60 }, { id: 'st', name: 'Stretching', emoji: '🧘', unit: 'min', goal: null }];
  assert.equal(L.computeStats(s, ctx).find(x => x.id === 'move').score, 0, 'two missed days, today not yet counted');
  s.health['2026-12-12'] = { byType: { pu: 30, st: 5 } };
  assert.equal(L.activityRatio(s, s.activities[0], '2026-12-12'), 0.5); assert.equal(L.activityRatio(s, s.activities[1], '2026-12-12'), 1);
  let mv = L.computeStats(s, ctx).find(x => x.id === 'move');
  assert.equal(mv.score, 25, '(0 + 0 + 0.75) / 3 days'); assert.equal(mv.value, '1/2 today');
  s.health['2026-12-10'] = { byType: { pu: 60, st: 1 } }; s.health['2026-12-11'] = { byType: { pu: 60, st: 1 } };
  mv = L.computeStats(s, ctx).find(x => x.id === 'move'); assert.equal(mv.score, 92);
  const q = L.questsForDay(s, '2026-12-12').filter(x => x.module === 'move');
  assert.deepEqual(q.map(x => [x.id, x.done]), [['act:pu', false], ['act:st', true]]);
});

t('savings and words', () => {
  const s = L.emptyState('2026-12-01');
  s.targets.savingsGoal = 100000; s.targets.savingsStart = 20000;
  s.money.push({ id: 'a', day: '2026-12-02', kind: 'saving', amount: 10000, category: '', note: '' });
  s.money.push({ id: 'b', day: '2026-12-03', kind: 'saving', amount: -5000, category: '', note: '' });
  s.money.push({ id: 'c', day: '2026-12-03', kind: 'expense', amount: 999, category: 'Food', note: '' });
  assert.equal(L.savedTotal(s), 25000);
  const st = L.computeStats(s, { today: '2026-12-12', masteredWords: 250, thaiXpTotal: 0 });
  assert.equal(st.find(x => x.id === 'savings').score, 25);
  assert.equal(st.find(x => x.id === 'words').score, 50);
  assert.equal(L.spentOn(s, '2026-12'), 999);
  assert.equal(L.spentOn(s, '2026-11'), 0);
});

t('dogs: walks per dog, care from reminders', () => {
  const s = L.emptyState('2026-12-12');
  s.dogs = [{ id: 'd1', name: 'Rex', breed: '', birthday: null, emoji: '🐕', notes: '' }, { id: 'd2', name: 'Mia', breed: '', birthday: null, emoji: '🐩', notes: '' }];
  const walk = (dogId) => s.dogLogs.push({ id: Math.random() + '', dogId, day: '2026-12-12', ts: 0, kind: 'walk' });
  walk('d1'); walk('d1'); walk('d2');
  const st = () => L.computeStats(s, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 });
  assert.equal(st().find(x => x.id === 'walks').score, 75);          // (1 + .5) / 2
  assert.equal(st().find(x => x.id === 'walks').value, '3/4 today');
  s.reminders = [{ id: 'r1', dogId: 'd1', title: 'Vaccine', due: '2026-12-01', everyDays: 365 }, { id: 'r2', dogId: 'd2', title: 'Meds', due: '2026-12-20', everyDays: null }];
  assert.equal(st().find(x => x.id === 'care').score, 50);
  assert.equal(st().find(x => x.id === 'care').value, '1 overdue');
});

t('quests only include dog quests when you have dogs', () => {
  const s = L.emptyState('2026-12-12');
  assert.equal(L.questsForDay(s, '2026-12-12').length, 3);
  assert.ok(!L.questsForDay(s, '2026-12-12').some(q => /water|drink/i.test(q.title)), 'no water quest');
  s.dogs.push({ id: 'd1', name: 'Rex', breed: '', birthday: null, emoji: '🐕', notes: '' });
  assert.equal(L.questsForDay(s, '2026-12-12').length, 5);
  assert.equal(L.questsForDay(s, '2026-12-12').find(q => q.id === 'walks').title, 'Walk Rex');
  assert.equal(L.dailyMoveTarget(s.targets), 30);
});

t('streak: counts back from today (or yesterday), stops at a miss and at createdDay', () => {
  const s = L.emptyState('2026-12-05');
  const good = (day) => { s.health[day] = { sleepH: 8, workoutMin: 40 }; s.noSpend[day] = true; };  // 3/4 quests
  good('2026-12-09'); good('2026-12-10'); good('2026-12-11');
  assert.equal(L.streak(s, '2026-12-12'), 3);                        // today not done yet → streak from yesterday
  good('2026-12-12');
  assert.equal(L.streak(s, '2026-12-12'), 4);
  good('2026-12-08'); good('2026-12-07'); good('2026-12-06'); good('2026-12-05');
  assert.equal(L.streak(s, '2026-12-12'), 8);                        // stops at createdDay
  delete s.health['2026-12-10']; delete s.noSpend['2026-12-10'];
  assert.equal(L.streak(s, '2026-12-12'), 2);
  assert.equal(L.streak(L.emptyState('2026-12-12'), '2026-12-12'), 0);
});

t('alcohol score: weekly total vs limit, heavy-day cap, unlogged days are alcohol-free', () => {
  assert.equal(L.alcoholScore(0, 7, 0), 100);
  assert.equal(L.alcoholScore(7, 7, 0), 100);
  assert.equal(L.alcoholScore(10.5, 7, 0), 50);           // 50% over → halfway
  assert.equal(L.alcoholScore(14, 7, 0), 0);              // double the limit → nothing
  assert.equal(L.alcoholScore(30, 7, 0), 0);
  assert.equal(L.alcoholScore(3, 7, 1), 60);              // a heavy day caps even a low total
  assert.equal(L.alcoholScore(0, 0, 0), 100); assert.equal(L.alcoholScore(1, 0, 0), 0);   // limit 0 = none at all
  const s = L.emptyState('2026-12-01');
  const at = (st) => L.computeStats(st, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'alcohol');
  assert.equal(at(s).score, null);                        // nothing tracked yet → nothing to judge
  s.health['2026-12-12'] = { sleepH: 8 };                 // tracking started, no drinks logged
  assert.equal(at(s).score, 100); assert.equal(at(s).value, '0/7 wk');
  s.health['2026-12-10'] = { alcohol: 2.6 }; s.health['2026-12-11'] = { alcohol: 1.3 };
  assert.equal(at(s).value, '3.9/7 wk'); assert.equal(at(s).score, 100);
  s.health['2026-12-09'] = { alcohol: 5 };                // one heavy day: total 8.9 → base 73, capped at 60
  assert.equal(at(s).score, 60);
  s.health['2026-12-09'] = { alcohol: 6 };                // total 9.9 → base 59 (already under the cap)
  assert.equal(at(s).score, 59);
  s.health['2026-12-05'] = { alcohol: 40 };               // outside the 7-day window → ignored
  assert.equal(at(s).value, '9.9/7 wk');
});

t('trend compares with the previous 7 days, only once there is history', () => {
  const ctx = { today: '2026-12-20', masteredWords: 0, thaiXpTotal: 0 };
  const s = L.emptyState('2026-12-01');
  const day = (d) => `2026-12-${String(d).padStart(2, '0')}`;
  for (let d = 14; d <= 19; d++) s.health[day(d)] = { sleepH: 7.5 };     // this week (today = 20th, not yet logged): perfect
  for (let d = 7; d <= 13; d++) s.health[day(d)] = { sleepH: 3.75 };     // the week before: half of the 7.5h target
  const sleep = L.computeStats(s, ctx).find(x => x.id === 'sleep');
  assert.equal(sleep.score, 100); assert.equal(sleep.trend, 50);                 // 50 → 100
  const early = L.emptyState('2026-12-18'); early.health['2026-12-19'] = { sleepH: 7.5 };
  assert.equal(L.computeStats(early, ctx).find(x => x.id === 'sleep').trend, null);   // not enough history
  assert.equal(L.computeStats(s, ctx).find(x => x.id === 'budget').trend, null);      // not a windowed stat
});

t('dog record due dates: windows and notices (dogs only)', () => {
  const today = '2026-12-12';
  assert.equal(L.docStatus({ kind: 'vaccine', expires: null }, today).level, 'none');
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2027-12-12' }, today).level, 'ok');
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2027-01-05' }, today).level, 'soon');     // 24 days < 30
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2027-02-05' }, today).level, 'ok');       // 55 days
  assert.equal(L.docStatus({ kind: 'pedigree', expires: '2027-01-30' }, today).level, 'soon');    // 60-day window for other papers
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2026-12-11' }, today).level, 'expired');
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2026-12-12' }, today).days, 0);
  const s = L.emptyState('2026-12-01');
  s.dogs = [{ id: 'd1', name: 'Rex', breed: '', birthday: null, emoji: '🐕', notes: '', sex: '', color: '', microchip: '', neutered: null, vet: '', vetPhone: '', hasPhoto: false }];
  const doc = (o) => ({ id: Math.random() + '', owner: 'd1', kind: 'vaccine', title: 'Rabies', date: null, expires: null, number: '', notes: '', hasImage: false, ...o });
  s.docs = [doc({ expires: '2027-12-12' }), doc({ title: 'Parvo', expires: '2026-12-20' }), doc({ title: 'DHPP', expires: '2026-12-01' }),
            doc({ owner: 'gone', title: 'Orphan', expires: '2026-12-13' })];
  const n = L.docNotices(s, today);
  assert.equal(n.length, 2);                                   // a record for a dog that no longer exists is ignored
  assert.equal(n[0].text, 'DHPP (Rex) was due 11 days ago');   // expired first
  assert.equal(n[1].text, 'Parvo (Rex) due in 8 days');
});

const mkTask = (id, attr, createdDay, done = [], repeat = true) => ({ id, attr, title: id, createdDay, repeat, done });
const mkTracker = (o) => ({ id: 'tr1', name: 'Drawing', emoji: '🎨', unit: 'min', target: 30, period: 'day', direction: 'atLeast', log: {}, createdDay: '2026-12-01', ...o });
const CTX = (today) => ({ today, masteredWords: 0, thaiXpTotal: 0 });

t('seven attributes in the right order, and where each built-in module starts', () => {
  assert.deepEqual(L.ATTRS.map(a => a.label), ['Intelligence', 'Charisma', 'Strength', 'Finance', 'Animal', 'Creativity', 'Business']);
  assert.deepEqual(L.ATTRS.map(a => a.short), ['INT', 'CHA', 'STR', 'FIN', 'ANI', 'CRE', 'BUS']);
  assert.equal(new Set(L.ATTRS.map(a => a.color)).size, 7);
  const s = L.emptyState('2026-12-01');
  const names = (attr) => L.modulesIn(s, attr).map(m => m.id);
  assert.deepEqual(names('intelligence'), ['thai']);
  assert.deepEqual(names('strength'), ['sleep', 'move', 'alcohol', 'weight', 'mood']);
  assert.deepEqual(names('finance'), ['spending', 'savings']);
  assert.deepEqual(names('animal'), ['dogs']);
  for (const a of ['charisma', 'creativity', 'business']) assert.deepEqual(names(a), []);
});

t('modules can be moved, reordered, renamed and hidden', () => {
  const s = L.emptyState('2026-12-01');
  s.layout = L.moveToAttr(s, 'alcohol', 'charisma');
  assert.deepEqual(L.modulesIn(s, 'charisma').map(m => m.id), ['alcohol']);
  assert.ok(!L.modulesIn(s, 'strength').some(m => m.id === 'alcohol'));
  s.layout = L.moveToAttr(s, 'weight', 'charisma');                       // lands after the existing one
  assert.deepEqual(L.modulesIn(s, 'charisma').map(m => m.id), ['alcohol', 'weight']);
  s.layout = L.reorderModule(s, 'weight', -1);
  assert.deepEqual(L.modulesIn(s, 'charisma').map(m => m.id), ['weight', 'alcohol']);
  s.layout = L.reorderModule(s, 'weight', -1);                            // already first → unchanged
  assert.deepEqual(L.modulesIn(s, 'charisma').map(m => m.id), ['weight', 'alcohol']);
  s.layout = L.reorderModule(s, 'alcohol', 1);                            // already last → unchanged
  assert.deepEqual(L.modulesIn(s, 'charisma').map(m => m.id), ['weight', 'alcohol']);
  s.layout = { ...s.layout, sleep: { ...s.layout.sleep, title: 'Rest' } };
  assert.equal(L.modulesIn(s, 'strength').find(m => m.id === 'sleep').title, 'Rest');
  assert.equal(L.modulesIn(s, 'strength').find(m => m.id === 'sleep').defaultTitle, 'Sleep');
  s.layout = { ...s.layout, move: { ...s.layout.move, hidden: true } };
  assert.ok(!L.modulesIn(s, 'strength').some(m => m.id === 'move'));
  assert.ok(L.modulesIn(s, 'strength', true).some(m => m.id === 'move'));       // still there, just hidden
  assert.equal(L.moduleAttr(s, 'alcohol'), 'charisma');
});

t('custom trackers: day and week, at-least and at-most', () => {
  const today = '2026-12-12';
  const s = L.emptyState('2026-12-01');
  let tr = mkTracker({ log: {} });
  assert.equal(L.trackerStatAt(s, tr, today).score, null);                          // never logged → nothing to judge
  tr = mkTracker({ log: { '2026-12-12': 15 } });
  assert.equal(L.trackerStatAt(s, tr, today).value, '15/30 min');
  // window = 12-06..12-12; 12-06..12-11 unlogged count 0, today 15/30 = .5 → 0.5/7
  assert.equal(L.trackerStatAt(s, tr, today).score, 7);
  tr = mkTracker({ log: Object.fromEntries(['06', '07', '08', '09', '10', '11', '12'].map(d => [`2026-12-${d}`, 30])) });
  assert.equal(L.trackerStatAt(s, tr, today).score, 100);
  tr = mkTracker({ createdDay: '2026-12-12', log: { '2026-12-12': 30 } });          // brand new tracker: only today is judged
  assert.equal(L.trackerStatAt(s, tr, today).score, 100);
  // weekly, at least: 60 of 120 → 50
  tr = mkTracker({ period: 'week', target: 120, unit: 'min', log: { '2026-12-10': 60 } });
  const w = L.trackerStatAt(s, tr, today);
  assert.equal(w.score, 50); assert.equal(w.value, '60/120 min'); assert.match(w.hint, /At least 120 min a week/);
  // weekly, at most (a limit): under = 100, double = 0, unlogged days are fine
  tr = mkTracker({ period: 'week', direction: 'atMost', target: 4, unit: 'cups', log: { '2026-12-10': 3 } });
  assert.equal(L.trackerStatAt(s, tr, today).score, 100);
  tr.log['2026-12-11'] = 5;                                                         // 8 = 2× the limit
  assert.equal(L.trackerStatAt(s, tr, today).score, 0);
  tr.log['2026-12-11'] = 2;                                                         // 5 vs 4 → 75
  assert.equal(L.trackerStatAt(s, tr, today).score, 75);
  // daily, at most
  tr = mkTracker({ direction: 'atMost', target: 2, unit: 'drinks', log: { '2026-12-11': 4 } });
  assert.equal(L.trackerStatAt(s, tr, today).score, 86);                            // 6 good days + one 0-day (4 vs 2 = 2× → 0) → 6/7
  // trend flows through allStats
  const st = L.emptyState('2026-12-01'); st.layout = { tr1: { attr: 'creativity', order: 0 } };
  st.trackers = [mkTracker({ log: Object.fromEntries(['13', '14', '15', '16', '17', '18', '19'].map(d => [`2026-12-${d}`, 30])) })];
  const stat = L.allStats(st, CTX('2026-12-20')).find(x => x.id === 't:tr1');
  assert.equal(stat.module, 'tr1'); assert.equal(stat.trend, 86);                   // this week 100 vs previous week 14 (… never logged → 0)
});

t('your own daily tasks: quests, history, streak, score', () => {
  const s = L.emptyState('2026-12-05');
  s.tasks = [mkTask('read', 'intelligence', '2026-12-05', ['2026-12-10', '2026-12-11', '2026-12-12']), mkTask('call', 'charisma', '2026-12-11', ['2026-12-12'])];
  const q12 = L.questsForDay(s, '2026-12-12');
  assert.ok(q12.find(q => q.taskId === 'read').done && q12.find(q => q.taskId === 'call').done);
  assert.equal(q12.find(q => q.taskId === 'call').attr, 'charisma');
  assert.equal(L.questsForDay(s, '2026-12-10').filter(q => q.taskId).length, 1);    // 'call' did not exist yet
  assert.equal(L.questsForDay(s, '2026-12-10').find(q => q.taskId === 'read').done, true);
  assert.equal(L.questsForDay(s, '2026-12-09').find(q => q.taskId === 'read').done, false);
  // the day counts for the streak when half of ALL quests (4 automatic + tasks) are done: 2 of 6 isn't enough
  assert.equal(L.dayCounts(s, '2026-12-12'), false);
  s.health['2026-12-12'] = { sleepH: 8, workoutMin: 40 };                           // 4 of 6
  assert.equal(L.dayCounts(s, '2026-12-12'), true);
  // task consistency score per attribute
  assert.equal(L.tasksScoreAt(s, 'intelligence', '2026-12-12'), 43);                // days 06..12: done on 10,11,12 → 3/7
  assert.equal(L.tasksScoreAt(s, 'charisma', '2026-12-12'), 50);                    // exists from the 11th: not done on 11 (0), done on 12 (1) → 1/2
  assert.equal(L.tasksScoreAt(s, 'finance', '2026-12-12'), null);                   // no tasks there
});

t('attribute summaries: score mix, XP that follows a moved module, empty attributes', () => {
  const today = '2026-12-12';
  const s = L.emptyState('2026-12-05');
  s.health[today] = { sleepH: 7.5 };                                                // sleep stat: 100, in Strength
  s.xp = { sleep: 120, alcohol: 40, spending: 15, 'task:charisma': 25 };
  const sum = () => Object.fromEntries(L.attrSummaries(s, { today, masteredWords: 0, thaiXpTotal: 30 }).map(a => [a.attr.id, a]));
  let a = sum();
  assert.equal(a.strength.xp, 160); assert.equal(a.strength.level, 2);              // sleep 120 + alcohol 40
  assert.equal(a.intelligence.xp, 30);                                              // Thai study's XP is the lesson XP
  assert.equal(a.finance.xp, 15); assert.equal(a.charisma.xp, 25);
  for (const k of ['charisma', 'creativity', 'business']) assert.equal(a[k].modules.length, 0);
  assert.equal(a.creativity.score, null); assert.equal(a.business.score, null);
  // move Alcohol to Charisma: its XP goes with it, the total is unchanged
  const total = (x) => Object.values(x).reduce((n, v) => n + v.xp, 0);
  const before = total(a);
  s.layout = L.moveToAttr(s, 'alcohol', 'charisma');
  a = sum();
  assert.equal(a.strength.xp, 120); assert.equal(a.charisma.xp, 65); assert.equal(total(a), before);
  assert.ok(a.charisma.stats.some(x => x.id === 'alcohol'));
  assert.ok(!a.strength.stats.some(x => x.id === 'alcohol'));
  // hidden modules stop counting toward the score and the quests
  s.layout = { ...s.layout, sleep: { ...s.layout.sleep, hidden: true } };
  a = sum();
  assert.ok(!a.strength.stats.some(x => x.id === 'sleep'));
  assert.ok(!L.questsForDay(s, today).some(q => q.id === 'sleep'));
  // score = mean of its stats and its task consistency
  s.layout = {}; s.health[today] = { sleepH: 7.5, workoutMin: 15 };                 // sleep 100, move ≈ 100 (prorated), alcohol 100
  s.tasks = [mkTask('lift', 'strength', '2026-12-05', [])];                         // never ticked: 0 over the days that exist
  a = sum();
  const strengthScores = a.strength.stats.map(x => x.score).filter(v => v !== null);
  const expect = Math.round((strengthScores.reduce((n, v) => n + v, 0) + 0) / (strengthScores.length + 1));
  assert.equal(a.strength.score, expect);
  assert.ok(a.strength.score < 100);
  // quests count per attribute
  assert.ok(a.strength.tasks.total >= 2);
  assert.equal(L.overallScore(a ? Object.values(a) : []) !== null, true);
});

t('XP totals and levels', () => {
  assert.equal(L.moduleXp({ xp: { sleep: 5 } }, { thaiXpTotal: 77 }, 'thai'), 77);
  assert.equal(L.moduleXp({ xp: { sleep: 5 } }, { thaiXpTotal: 77 }, 'sleep'), 5);
  assert.equal(L.moduleXp({ xp: {} }, { thaiXpTotal: 0 }, 'weight'), 0);
});

t('levels', () => {
  assert.equal(L.levelOf(0), 1); assert.equal(L.levelOf(99), 1); assert.equal(L.levelOf(100), 2);
  // exponential: each level costs 30% more than the last (100, 130, 169, 220, 286 …)
  assert.equal(L.xpForLevel(2), 100); assert.equal(L.xpForLevel(3), 230); assert.equal(L.xpForLevel(5), 619);
  assert.equal(L.levelOf(229), 2); assert.equal(L.levelOf(230), 3); assert.equal(L.levelOf(618), 4); assert.equal(L.levelOf(619), 5);
  assert.ok(Math.abs(L.levelProgress(150) - 50 / 130) < 1e-9);
  assert.ok(L.xpForLevel(11) - L.xpForLevel(10) > 10 * (L.xpForLevel(2) - L.xpForLevel(1)), 'level 10→11 costs far more than 1→2');
  assert.equal(L.overallLevel(399), 1); assert.equal(L.overallLevel(400), 2); assert.equal(L.overallLevel(919), 2); assert.equal(L.overallLevel(920), 3);
  { let prev = 1; for (let x = 0; x < 200000; x += 37) { const lv = L.levelOf(x); assert.ok(lv >= prev); prev = lv; const p = L.levelProgress(x); assert.ok(p >= 0 && p < 1); } }
  // decay: missed days cost XP, a run of misses costs more each day, doing something stops it
  { const T = '2026-03-06'; const ctx = { today: T, masteredWords: 0, thaiXpTotal: 0 };
    const mk = days => { const s0 = L.emptyState('2026-03-01'); s0.tasks = [{ id: 't1', attr: 'strength', title: 'x', createdDay: '2026-03-01', repeat: true, done: days }]; return s0; };
    const none = L.attrDecay(L.emptyState('2026-03-01'), 'strength', T);
    assert.deepEqual(none, { decay: 0, missed: 0, idleDays: 0 }, 'never used = nothing to lose');
    assert.deepEqual(L.attrDecay(mk(['2026-03-06']), 'strength', T), { decay: 0, missed: 0, idleDays: 0 }, 'first use today = no decay');
    assert.deepEqual(L.attrDecay(mk(['2026-03-01', '2026-03-02']), 'strength', T), { decay: 30, missed: 3, idleDays: 3 }, '5+10+15 for three days in a row');
    assert.deepEqual(L.attrDecay(mk(['2026-03-01', '2026-03-02', '2026-03-04']), 'strength', T), { decay: 10, missed: 2, idleDays: 1 }, 'doing something resets the run');
    assert.equal(L.attrDecay(mk(['2026-03-01', '2026-03-02']), 'charisma', T).decay, 0, 'other attributes are untouched');
    assert.equal(L.attrDecay(mk(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05']), 'strength', T).decay, 0, 'nothing missed up to yesterday');
    // capped step and 30-day window
    const long = mk(['2026-01-01']); const far = L.attrDecay(long, 'strength', '2026-03-06');
    assert.equal(far.missed, 30); assert.equal(far.decay, 5 * (1 + 2 + 3 + 4 + 5) + 30 * 25, 'step caps at 30 XP/day');
    // other sources count as activity
    const s1 = L.emptyState('2026-03-01'); s1.health['2026-03-01'] = { sleepH: 7 }; s1.health['2026-03-02'] = { byType: { pushups: 50 } }; s1.health['2026-03-03'] = { alcohol: 4 };
    assert.deepEqual([...L.activeDays(s1, 'strength')].sort(), ['2026-03-01', '2026-03-02'], 'sleep and reps count; drinking does not');
    const s2 = L.emptyState('2026-03-01'); s2.money.push({ id: 'a', day: '2026-03-02', kind: 'saving', amount: 5, category: '', note: '' }, { id: 'b', day: '2026-03-03', kind: 'expense', amount: 5, category: 'Food', note: '' }); s2.noSpend['2026-03-04'] = true;
    assert.deepEqual([...L.activeDays(s2, 'finance')].sort(), ['2026-03-02', '2026-03-03', '2026-03-04']);
    // summary: XP is earned minus decay, floored at 0
    const s3 = mk(['2026-03-01', '2026-03-02']); s3.xp = { sleep: 100, 'task:strength': 10 };
    const sm = L.attrSummaries(s3, ctx).find(a => a.attr.id === 'strength');
    assert.equal(sm.earned, 110); assert.equal(sm.decay, 30); assert.equal(sm.xp, 80); assert.equal(sm.level, 1);
    s3.xp = { sleep: 10 }; assert.equal(L.attrSummaries(s3, ctx).find(a => a.attr.id === 'strength').xp, 0, 'never negative');
  }
  // one-off tasks: stay until ticked, show as done that day, then drop off
  { const one = mkTask('once', 'strength', '2026-12-05', [], false);
    assert.ok(L.taskActiveOn(one, '2026-12-05') && L.taskActiveOn(one, '2026-12-12'), 'open until done, even if overdue');
    assert.ok(!L.taskActiveOn(one, '2026-12-04'), 'not before it exists');
    const done = { ...one, done: ['2026-12-09'] };
    assert.ok(L.taskActiveOn(done, '2026-12-08') && L.taskActiveOn(done, '2026-12-09'), 'visible up to and on the day it was done');
    assert.ok(!L.taskActiveOn(done, '2026-12-10'), 'gone the day after');
    const rep = mkTask('daily', 'strength', '2026-12-05', ['2026-12-09'], true);
    assert.ok(L.taskActiveOn(rep, '2026-12-10') && L.taskActiveOn(rep, '2026-12-20'), 'repeating ones always come back');
    const s0 = L.emptyState('2026-12-05'); s0.tasks = [done, rep];
    assert.deepEqual(L.questsForDay(s0, '2026-12-10').filter(q => q.taskId).map(q => q.taskId), ['daily']);
    assert.deepEqual(L.questsForDay(s0, '2026-12-09').filter(q => q.taskId).map(q => q.taskId), ['once', 'daily']); }
  // activity types
  assert.equal(L.DEFAULT_ACTIVITIES.length, 0);
  assert.equal(L.emptyState().activities.length, 0);
  { const s0 = L.emptyState('2026-03-10'); s0.health['2026-03-09'] = { workoutMin: 40, byType: { run: 25, gym: 15 } }; s0.health['2026-03-10'] = { workoutMin: 30, byType: { run: 30 } }; s0.health['2026-02-20'] = { byType: { run: 99 } };
    assert.equal(L.activityWeekMin(s0, 'run', '2026-03-10'), 55); assert.equal(L.activityWeekMin(s0, 'gym', '2026-03-10'), 15); assert.equal(L.activityWeekMin(s0, 'swim', '2026-03-10'), 0); }
  assert.equal(L.levelOf(-5), 1);
});

t('reminders roll forward', () => {
  const r = { id: 'x', dogId: 'd', title: 't', due: '2026-12-01', everyDays: 30 };
  assert.equal(L.nextDue(r, '2026-12-12'), '2027-01-11');            // overdue: from today
  assert.equal(L.nextDue({ ...r, due: '2026-12-20' }, '2026-12-12'), '2027-01-19');   // early: from due date
  assert.equal(L.nextDue({ ...r, everyDays: null }, '2026-12-12'), null);
  assert.equal(L.dueLabel('2026-12-10', '2026-12-12'), '2 days overdue');
  assert.equal(L.dueLabel('2026-12-12', '2026-12-12'), 'due today');
  assert.equal(L.dueLabel('2026-12-13', '2026-12-12'), 'due tomorrow');
  assert.equal(L.dueLabel('2026-12-19', '2026-12-12'), 'in 7 days');
});

t('money formatting', () => {
  assert.equal(L.fmt1(1.30000001), '1.3'); assert.equal(L.fmt1(2), '2');
  assert.equal(L.fmtShort(950), '950'); assert.equal(L.fmtShort(1251), '1.3k'); assert.equal(L.fmtShort(30000), '30k'); assert.equal(L.fmtShort(25000), '25k'); assert.equal(L.fmtShort(2500000), '2.5M'); assert.equal(L.fmtShort(-1500), '−1.5k'); assert.equal(L.fmtShort(0), '0');
  assert.equal(L.fmtMoney(1234567), '1,234,567'); assert.equal(L.fmtMoney(999.6), '1,000'); assert.equal(L.fmtMoney(0), '0');
});

console.log(`✓ life logic: ${n} test groups passed`);
