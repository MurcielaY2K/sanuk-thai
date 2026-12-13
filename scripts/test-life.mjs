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

t('move is prorated while new, then rolling 7 days', () => {
  const s = L.emptyState('2026-12-12'); s.health['2026-12-12'] = { workoutMin: 30 };
  let mv = L.computeStats(s, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'move');
  assert.equal(mv.score, 100);                                       // 30 ≥ 150/7
  const s2 = L.emptyState('2026-12-01');
  s2.health['2026-12-08'] = { workoutMin: 75 };
  mv = L.computeStats(s2, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'move');
  assert.equal(mv.score, 50);
  s2.health['2026-12-01'] = { workoutMin: 999 };                     // outside the 7-day window
  mv = L.computeStats(s2, { today: '2026-12-12', masteredWords: 0, thaiXpTotal: 0 }).find(x => x.id === 'move');
  assert.equal(mv.score, 50);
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
  assert.equal(L.questsForDay(s, '2026-12-12').length, 4);
  assert.ok(!L.questsForDay(s, '2026-12-12').some(q => /water|drink/i.test(q.title)), 'no water quest');
  s.dogs.push({ id: 'd1', name: 'Rex', breed: '', birthday: null, emoji: '🐕', notes: '' });
  assert.equal(L.questsForDay(s, '2026-12-12').length, 6);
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

t('document expiry windows and notices', () => {
  const today = '2026-12-12';
  assert.equal(L.docStatus({ kind: 'passport', expires: null }, today).level, 'none');
  assert.equal(L.docStatus({ kind: 'passport', expires: '2027-12-12' }, today).level, 'ok');
  assert.equal(L.docStatus({ kind: 'passport', expires: '2027-04-01' }, today).level, 'soon');   // < 180 days
  assert.equal(L.docStatus({ kind: 'licence', expires: '2027-04-01' }, today).level, 'ok');       // 60-day window
  assert.equal(L.docStatus({ kind: 'licence', expires: '2027-01-30' }, today).level, 'soon');
  assert.equal(L.docStatus({ kind: 'vaccine', expires: '2027-01-05' }, today).level, 'soon');     // 24 days
  assert.equal(L.docStatus({ kind: 'passport', expires: '2026-12-11' }, today).level, 'expired');
  assert.equal(L.docStatus({ kind: 'passport', expires: '2026-12-12' }, today).days, 0);
  const s = L.emptyState('2026-12-01');
  s.dogs = [{ id: 'd1', name: 'Rex', breed: '', birthday: null, emoji: '🐕', notes: '', sex: '', color: '', microchip: '', neutered: null, vet: '', vetPhone: '', hasPhoto: false }];
  const doc = (o) => ({ id: Math.random() + '', owner: 'me', kind: 'passport', title: 'Passport', date: null, expires: null, number: '', notes: '', hasImage: false, ...o });
  s.docs = [doc({ expires: '2027-12-12' }), doc({ expires: '2027-03-01' }), doc({ title: 'Visa', kind: 'visa', expires: '2026-12-01' }),
            doc({ owner: 'd1', kind: 'vaccine', title: 'Rabies', expires: '2026-12-20' })];
  const n = L.docNotices(s, today);
  assert.equal(n.length, 3);
  assert.equal(n[0].level, 'expired'); assert.equal(n[0].text, 'Visa expired 11 days ago');
  assert.ok(n.some(x => x.text === 'Passport expires in 79 days'));
  assert.ok(n.some(x => x.text === 'Rabies (Rex) due in 8 days'));
});

t('levels', () => {
  assert.equal(L.levelOf(0), 1); assert.equal(L.levelOf(99), 1); assert.equal(L.levelOf(100), 2);
  assert.equal(L.levelProgress(150), 0.5);
  assert.equal(L.overallLevel(399), 1); assert.equal(L.overallLevel(400), 2);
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
