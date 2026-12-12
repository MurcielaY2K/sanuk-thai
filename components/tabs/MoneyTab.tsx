import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Screen, Card, SectionTitle, Btn, Chip, Field, Empty, ErrorText, Bar, parseNum } from '../life/ui';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import {
  DOMAIN_META, EXPENSE_CATEGORIES, INCOME_CATEGORIES, MoneyKind, addDays, fmtMoney, monthOf, spentOn, incomeOn,
  savedTotal, parseDay, daysInMonth,
} from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const M = DOMAIN_META.money;
const CUR = '฿';
const KIND_LABEL: Record<MoneyKind, string> = { expense: 'Expense', income: 'Income', saving: 'Savings' };

export default function MoneyTab() {
  const { life, today } = useLife();
  const { addMoney, updateMoney, deleteMoney, setNoSpend, setTargets } = useLifeStore.getState();
  const t = life.targets;
  const month = monthOf(today);

  const spent = spentOn(life, month);
  const income = incomeOn(life, month);
  const saved = savedTotal(life);
  const dayOfMonth = parseDay(today).getDate();
  const dim = daysInMonth(today);
  const pace = dayOfMonth / dim;
  const allowed = t.monthlyBudget ? t.monthlyBudget * pace : null;
  const daysLeft = dim - dayOfMonth + 1;
  const perDay = t.monthlyBudget ? Math.max(0, (t.monthlyBudget - spent) / daysLeft) : null;

  // ── add form ───────────────────────────────────────────────────────────
  const [kind, setKind] = useState<MoneyKind>('expense');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('Food');
  const [note, setNote] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [withdraw, setWithdraw] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const pickKind = (k: MoneyKind) => { setKind(k); setCat(k === 'expense' ? 'Food' : k === 'income' ? 'Salary' : ''); setErr(null); };
  const add = () => {
    const n = parseNum(amount);
    if (n === null || Number.isNaN(n) || n <= 0) return setErr('Enter an amount greater than 0.');
    const e = addMoney({
      kind, amount: kind === 'saving' && withdraw ? -n : n, category: kind === 'saving' ? 'Savings' : cat,
      note, day: when === 'today' ? today : addDays(today, -1),
    });
    if (e) return setErr(e);
    setErr(null); setAmount(''); setNote('');
    setFlash(`✓ Added ${CUR}${fmtMoney(n)}`);
    setTimeout(() => setFlash(null), 1800);
  };

  // ── targets ────────────────────────────────────────────────────────────
  const [tBudget, setTBudget] = useState(t.monthlyBudget ? String(t.monthlyBudget) : '');
  const [tGoal, setTGoal] = useState(t.savingsGoal ? String(t.savingsGoal) : '');
  const [tStart, setTStart] = useState(t.savingsStart ? String(t.savingsStart) : '');
  const [tErr, setTErr] = useState<string | null>(null);
  const [tSaved, setTSaved] = useState(false);
  const saveTargets = () => {
    const b = parseNum(tBudget), g = parseNum(tGoal), st = parseNum(tStart);
    if ([b, g, st].some(v => v !== null && (Number.isNaN(v) || v < 0 || v > 1e9))) return setTErr('Use plain positive numbers.');
    setTErr(null);
    setTargets({ monthlyBudget: b && b > 0 ? b : null, savingsGoal: g && g > 0 ? g : null, savingsStart: st ?? 0 });
    setTSaved(true);
    setTimeout(() => setTSaved(false), 1500);
  };

  // ── breakdown + recent ─────────────────────────────────────────────────
  const byCat = new Map<string, number>();
  for (const e of life.money) if (e.kind === 'expense' && monthOf(e.day) === month) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const sorted = [...life.money].sort((a, b) => (a.day === b.day ? (a.id < b.id ? 1 : -1) : a.day < b.day ? 1 : -1));
  const [shown, setShown] = useState(15);
  const recent = sorted.slice(0, shown);
  const [confirm, setConfirm] = useState<string | null>(null);

  // ── edit an existing entry ─────────────────────────────────────────────
  const [editId, setEditId] = useState<string | null>(null);
  const [eAmount, setEAmount] = useState('');
  const [eCat, setECat] = useState('');
  const [eNote, setENote] = useState('');
  const [eDay, setEDay] = useState('');
  const [eErr, setEErr] = useState<string | null>(null);
  const startEdit = (e: (typeof life.money)[number]) => {
    setEditId(e.id); setEAmount(String(Math.abs(e.amount))); setECat(e.category); setENote(e.note); setEDay(e.day); setEErr(null);
    setConfirm(null);
  };
  const saveEdit = (e: (typeof life.money)[number]) => {
    const n = parseNum(eAmount);
    if (n === null || Number.isNaN(n) || n <= 0) return setEErr('Enter an amount greater than 0.');
    const err = updateMoney(e.id, { amount: e.kind === 'saving' && e.amount < 0 ? -n : n, category: e.kind === 'saving' ? 'Savings' : eCat, note: eNote, day: eDay.trim() });
    if (err) return setEErr(err);
    setEditId(null);
  };
  const noSpend = !!life.noSpend[today];
  const spentToday = life.money.some(e => e.day === today && e.kind === 'expense');

  const over = allowed !== null && spent > allowed;

  return (
    <Screen title="Money" emoji={M.emoji} color={M.dark} subtitle={new Date(parseDay(today)).toLocaleString('en', { month: 'long', year: 'numeric' })}>
      {/* THIS MONTH */}
      <Card>
        <SectionTitle>THIS MONTH</SectionTitle>
        <View style={s.cols}>
          <View style={s.col}><Text style={s.k}>SPENT</Text><Text style={[s.v, { color: over ? Colors.wrong : Colors.text }]}>{CUR}{fmtMoney(spent)}</Text></View>
          <View style={s.col}><Text style={s.k}>INCOME</Text><Text style={s.v}>{CUR}{fmtMoney(income)}</Text></View>
          <View style={s.col}><Text style={s.k}>NET</Text><Text style={[s.v, { color: income - spent >= 0 ? Colors.jade : Colors.wrong }]}>{income - spent < 0 ? '−' : ''}{CUR}{fmtMoney(Math.abs(income - spent))}</Text></View>
        </View>
        {t.monthlyBudget ? (
          <View style={{ gap: 6 }}>
            <View style={{ justifyContent: 'center' }}>
              <Bar pct={spent / t.monthlyBudget} color={over ? Colors.wrong : M.color} height={12} />
              <View pointerEvents="none" style={[s.paceMark, { left: `${Math.round(pace * 100)}%` as any }]} />
            </View>
            <Text style={s.dim}>
              {CUR}{fmtMoney(spent)} of {CUR}{fmtMoney(t.monthlyBudget)} · {over
                ? `over pace by ${CUR}${fmtMoney(spent - allowed!)}`
                : `on pace (${CUR}${fmtMoney(allowed! - spent)} under)`}
            </Text>
            <Text style={s.dim}>You can spend about <Text style={s.strong}>{CUR}{fmtMoney(perDay ?? 0)}</Text> a day for the rest of the month.</Text>
          </View>
        ) : <Empty>Set a monthly budget below to track your pace.</Empty>}
      </Card>

      {/* SAVINGS */}
      <Card>
        <SectionTitle>🎯 SAVINGS</SectionTitle>
        {t.savingsGoal ? (
          <>
            <View style={s.bigRow}><Text style={[s.big, { color: M.dark }]}>{CUR}{fmtMoney(saved)}</Text><Text style={s.dim}>of {CUR}{fmtMoney(t.savingsGoal)}</Text></View>
            <Bar pct={saved / t.savingsGoal} color={M.color} height={12} />
            <Text style={s.dim}>{saved >= t.savingsGoal ? 'Goal reached! 🎉' : `${CUR}${fmtMoney(t.savingsGoal - saved)} to go`}</Text>
          </>
        ) : <Empty>Set a savings goal below.</Empty>}
      </Card>

      {/* ADD */}
      <Card>
        <SectionTitle right={flash ? <Text style={s.ok}>{flash}</Text> : undefined}>ADD</SectionTitle>
        <View style={s.chips}>
          {(['expense', 'income', 'saving'] as MoneyKind[]).map(k => <Chip key={k} label={KIND_LABEL[k]} active={kind === k} color={M.color} onPress={() => pickKind(k)} />)}
        </View>
        <View style={s.twoCol}>
          <Field label="AMOUNT" value={amount} onChangeText={setAmount} numeric suffix={CUR} placeholder="0" onSubmit={add} />
        </View>
        {kind !== 'saving' ? (
          <View style={s.chips}>
            {(kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(c => <Chip key={c} label={c} active={cat === c} color={M.color} onPress={() => setCat(c)} />)}
          </View>
        ) : (
          <View style={s.chips}>
            <Chip label="Add to savings" active={!withdraw} color={M.color} onPress={() => setWithdraw(false)} />
            <Chip label="Take out" active={withdraw} color={M.color} onPress={() => setWithdraw(true)} />
          </View>
        )}
        <Field label="NOTE (OPTIONAL)" value={note} onChangeText={setNote} placeholder="e.g. lunch with P’" maxLength={120} onSubmit={add} />
        <View style={s.chips}>
          <Chip label="Today" active={when === 'today'} color={M.color} onPress={() => setWhen('today')} />
          <Chip label="Yesterday" active={when === 'yesterday'} color={M.color} onPress={() => setWhen('yesterday')} />
        </View>
        <ErrorText>{err}</ErrorText>
        <Btn label={`ADD ${KIND_LABEL[kind].toUpperCase()}`} color={M.color} onPress={add} />
        {!spentToday && (
          <Btn ghost label={noSpend ? '✓ NO-SPEND DAY (TAP TO UNDO)' : 'MARK TODAY AS NO-SPEND'} onPress={() => setNoSpend(today, !noSpend)} />
        )}
      </Card>

      {/* BREAKDOWN */}
      <Card>
        <SectionTitle>WHERE IT WENT</SectionTitle>
        {cats.length === 0 ? <Empty>No spending logged this month.</Empty> : cats.map(([c, v]) => (
          <View key={c} style={{ gap: 3 }}>
            <View style={s.rowBetween}><Text style={s.strong}>{c}</Text><Text style={s.dim}>{CUR}{fmtMoney(v)} · {Math.round((v / spent) * 100)}%</Text></View>
            <Bar pct={v / cats[0][1]} color={M.color} />
          </View>
        ))}
      </Card>

      {/* RECENT */}
      <Card>
        <SectionTitle>RECENT</SectionTitle>
        {recent.length === 0 ? <Empty>Nothing logged yet.</Empty> : recent.map((e, i) => (
          editId === e.id ? (
            <View key={e.id} style={[s.editBox, i > 0 && s.entryDivider]}>
              <Text style={s.k}>EDIT {KIND_LABEL[e.kind].toUpperCase()}</Text>
              <View style={s.twoCol}>
                <Field label="AMOUNT" value={eAmount} onChangeText={setEAmount} numeric suffix={CUR} />
                <Field label="DATE (YYYY-MM-DD)" value={eDay} onChangeText={setEDay} maxLength={10} />
              </View>
              {e.kind !== 'saving' && (
                <View style={s.chips}>
                  {(e.kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(c => <Chip key={c} label={c} active={eCat === c} color={M.color} onPress={() => setECat(c)} />)}
                </View>
              )}
              <Field label="NOTE" value={eNote} onChangeText={setENote} maxLength={120} />
              <ErrorText>{eErr}</ErrorText>
              <View style={s.chips}>
                <Btn small label="SAVE CHANGES" color={M.color} onPress={() => saveEdit(e)} />
                <Btn small ghost label="CANCEL" onPress={() => setEditId(null)} />
              </View>
            </View>
          ) : (
            <View key={e.id} style={[s.entry, i > 0 && s.entryDivider]}>
              <View style={{ flex: 1 }}>
                <Text style={s.strong}>{e.kind === 'saving' ? (e.amount < 0 ? 'Savings withdrawal' : 'Savings deposit') : e.category}{e.note ? ` · ${e.note}` : ''}</Text>
                <Text style={s.dim}>{e.day}</Text>
              </View>
              <Text style={[s.amt, { color: e.kind === 'expense' ? Colors.text : e.amount < 0 ? Colors.wrong : Colors.jade }]}>
                {e.kind === 'expense' ? '−' : e.amount < 0 ? '−' : '+'}{CUR}{fmtMoney(Math.abs(e.amount))}
              </Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit entry" onPress={() => startEdit(e)} style={s.del} activeOpacity={0.7}>
                <Text style={s.delText}>✎</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={confirm === e.id ? 'Confirm delete entry' : 'Delete entry'}
                onPress={() => { if (confirm === e.id) { deleteMoney(e.id); setConfirm(null); } else setConfirm(e.id); }}
                style={s.del} activeOpacity={0.7}
              >
                <Text style={[s.delText, confirm === e.id && { color: Colors.wrong }]}>{confirm === e.id ? 'Delete?' : '✕'}</Text>
              </TouchableOpacity>
            </View>
          )
        ))}
        {sorted.length > shown && <Btn small ghost label={`SHOW MORE (${sorted.length - shown} older)`} onPress={() => setShown(n => n + 15)} />}
      </Card>

      {/* TARGETS */}
      <Card>
        <SectionTitle>🎯 TARGETS</SectionTitle>
        <View style={s.twoCol}>
          <Field label="MONTHLY BUDGET" value={tBudget} onChangeText={setTBudget} numeric suffix={CUR} placeholder="e.g. 30000" />
          <Field label="SAVINGS GOAL" value={tGoal} onChangeText={setTGoal} numeric suffix={CUR} placeholder="e.g. 200000" />
        </View>
        <Field label="ALREADY SAVED WHEN YOU STARTED" value={tStart} onChangeText={setTStart} numeric suffix={CUR} placeholder="0" />
        <ErrorText>{tErr}</ErrorText>
        <Btn label={tSaved ? '✓ SAVED' : 'SAVE TARGETS'} color={M.color} onPress={saveTargets} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  cols: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, gap: 2 },
  k: { color: Colors.textDim, fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  v: { color: Colors.text, fontSize: 18, fontFamily: Fonts.hud },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  strong: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  ok: { color: Colors.jade, fontSize: 11, fontFamily: Fonts.hud },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  big: { fontSize: 30, fontFamily: Fonts.hud },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  twoCol: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  paceMark: { position: 'absolute', top: -3, bottom: -3, width: 2, backgroundColor: Colors.borderStrong },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  entryDivider: { borderTopWidth: 1, borderTopColor: Colors.border },
  editBox: { gap: 10, paddingVertical: 10 },
  amt: { fontSize: 14, fontFamily: Fonts.hud },
  del: { minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center' },
  delText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.body, fontWeight: '700' },
});
