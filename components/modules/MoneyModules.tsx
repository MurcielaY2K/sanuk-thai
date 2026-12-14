import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Btn, Chip, Field, Empty, ErrorText, Bar, parseNum } from '../life/ui';
import { SubTitle, mstyles as m, Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, MoneyKind, MoneyEntry, addDays, fmtMoney, monthOf, spentOn, incomeOn, savedTotal, parseDay, daysInMonth,
} from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const CUR = '฿';

// The editable list of entries shared by Spending and Savings.
function EntryList({ kinds, accent, empty }: { kinds: MoneyKind[]; accent: Accent; empty: string }) {
  const money = useLifeStore(st => st.money);
  const { updateMoney, deleteMoney } = useLifeStore.getState();
  const sorted = money.filter(e => kinds.includes(e.kind))
    .sort((a, b) => (a.day === b.day ? (a.id < b.id ? 1 : -1) : a.day < b.day ? 1 : -1));
  const [shown, setShown] = useState(10);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [amount, setAmount] = useState(''); const [cat, setCat] = useState(''); const [note, setNote] = useState(''); const [day, setDay] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const start = (e: MoneyEntry) => { setEditId(e.id); setAmount(String(Math.abs(e.amount))); setCat(e.category); setNote(e.note); setDay(e.day); setErr(null); setConfirm(null); };
  const save = (e: MoneyEntry) => {
    const n = parseNum(amount);
    if (n === null || Number.isNaN(n) || n <= 0) return setErr('Enter an amount greater than 0.');
    const r = updateMoney(e.id, { amount: e.kind === 'saving' && e.amount < 0 ? -n : n, category: e.kind === 'saving' ? 'Savings' : cat, note, day: day.trim() });
    if (r) return setErr(r);
    setEditId(null);
  };
  if (!sorted.length) return <Empty>{empty}</Empty>;
  return (
    <View>
      {sorted.slice(0, shown).map((e, i) => editId === e.id ? (
        <View key={e.id} style={[{ gap: 10, paddingVertical: 10 }, i > 0 && m.divider]}>
          <Text style={m.k}>EDIT ENTRY</Text>
          <View style={m.row}>
            <Field label="AMOUNT" value={amount} onChangeText={setAmount} numeric suffix={CUR} />
            <Field label="DATE (YYYY-MM-DD)" value={day} onChangeText={setDay} maxLength={10} />
          </View>
          {e.kind !== 'saving' && (
            <View style={m.chips}>{(e.kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(c => <Chip key={c} label={c} active={cat === c} color={accent.color} onPress={() => setCat(c)} />)}</View>
          )}
          <Field label="NOTE" value={note} onChangeText={setNote} maxLength={120} />
          <ErrorText>{err}</ErrorText>
          <View style={m.chips}>
            <Btn small label="SAVE CHANGES" color={accent.color} onPress={() => save(e)} />
            <Btn small ghost label="CANCEL" onPress={() => setEditId(null)} />
          </View>
        </View>
      ) : (
        <View key={e.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }, i > 0 && m.divider]}>
          <View style={{ flex: 1 }}>
            <Text style={m.strong}>{e.kind === 'saving' ? (e.amount < 0 ? 'Savings withdrawal' : 'Savings deposit') : e.category}{e.note ? ` · ${e.note}` : ''}</Text>
            <Text style={m.dim}>{e.day}</Text>
          </View>
          <Text style={{ fontSize: 14, fontFamily: Fonts.hud, color: e.kind === 'expense' ? Colors.text : e.amount < 0 ? Colors.wrong : Colors.jade }}>
            {e.kind === 'expense' || e.amount < 0 ? '−' : '+'}{CUR}{fmtMoney(Math.abs(e.amount))}
          </Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit entry" onPress={() => start(e)} style={{ minWidth: 34, height: 32, alignItems: 'center', justifyContent: 'center' }} activeOpacity={0.7}>
            <Text style={{ color: Colors.textMuted, fontSize: 14, fontWeight: '700' }}>✎</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={confirm === e.id ? 'Confirm delete entry' : 'Delete entry'}
            onPress={() => { if (confirm === e.id) { deleteMoney(e.id); setConfirm(null); } else setConfirm(e.id); }} style={{ minWidth: 34, height: 32, alignItems: 'center', justifyContent: 'center' }} activeOpacity={0.7}>
            <Text style={{ color: confirm === e.id ? Colors.wrong : Colors.textMuted, fontSize: 13, fontWeight: '700' }}>{confirm === e.id ? 'Delete?' : '✕'}</Text>
          </TouchableOpacity>
        </View>
      ))}
      {sorted.length > shown && <Btn small ghost label={`SHOW MORE (${sorted.length - shown} older)`} onPress={() => setShown(n => n + 10)} />}
    </View>
  );
}

function TargetFields({ accent, fields, onSave }: {
  accent: Accent;
  fields: { key: string; label: string; value: string; placeholder?: string }[];
  onSave: (vals: Record<string, number | null>) => string | null;
}) {
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(fields.map(f => [f.key, f.value])));
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const sig = fields.map(f => f.value).join('|');
  useEffect(() => { setVals(Object.fromEntries(fields.map(f => [f.key, f.value]))); /* eslint-disable-next-line */ }, [sig]);
  const save = () => {
    const out: Record<string, number | null> = {};
    for (const f of fields) {
      const n = parseNum(vals[f.key] ?? '');
      if (Number.isNaN(n) || (n !== null && (n < 0 || n > 1e9))) return setErr('Use plain positive numbers.');
      out[f.key] = n;
    }
    const e = onSave(out);
    setErr(e); if (!e) { setSaved(true); setTimeout(() => setSaved(false), 1500); }
  };
  return (
    <View style={{ gap: 8 }}>
      <SubTitle>🎯 TARGETS</SubTitle>
      <View style={m.row}>
        {fields.slice(0, 2).map(f => <Field key={f.key} label={f.label} value={vals[f.key] ?? ''} onChangeText={v => setVals(p => ({ ...p, [f.key]: v }))} numeric suffix={CUR} placeholder={f.placeholder} />)}
      </View>
      {fields.slice(2).map(f => <Field key={f.key} label={f.label} value={vals[f.key] ?? ''} onChangeText={v => setVals(p => ({ ...p, [f.key]: v }))} numeric suffix={CUR} placeholder={f.placeholder} />)}
      <ErrorText>{err}</ErrorText>
      <Btn label={saved ? '✓ SAVED' : 'SAVE TARGETS'} color={accent.color} onPress={save} />
    </View>
  );
}

// ── Spending ────────────────────────────────────────────────────────────────
export function SpendingModule({ accent }: { accent: Accent }) {
  const { life, today } = useLife();
  const { addMoney, setNoSpend, setTargets } = useLifeStore.getState();
  const t = life.targets, month = monthOf(today);
  const spent = spentOn(life, month), income = incomeOn(life, month);
  const dom = parseDay(today).getDate(), dim = daysInMonth(today);
  const pace = dom / dim, allowed = t.monthlyBudget ? t.monthlyBudget * pace : null;
  const perDay = t.monthlyBudget ? Math.max(0, (t.monthlyBudget - spent) / (dim - dom + 1)) : null;
  const over = allowed !== null && spent > allowed;

  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState(''); const [cat, setCat] = useState('Food'); const [note, setNote] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [err, setErr] = useState<string | null>(null); const [flash, setFlash] = useState<string | null>(null);
  const pickKind = (k: 'expense' | 'income') => { setKind(k); setCat(k === 'expense' ? 'Food' : 'Salary'); setErr(null); };
  const add = () => {
    const n = parseNum(amount);
    if (n === null || Number.isNaN(n) || n <= 0) return setErr('Enter an amount greater than 0.');
    const e = addMoney({ kind, amount: n, category: cat, note, day: when === 'today' ? today : addDays(today, -1) });
    if (e) return setErr(e);
    setErr(null); setAmount(''); setNote(''); setFlash(`✓ Added ${CUR}${fmtMoney(n)}`); setTimeout(() => setFlash(null), 1800);
  };
  const byCat = new Map<string, number>();
  for (const e of life.money) if (e.kind === 'expense' && monthOf(e.day) === month) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const noSpend = !!life.noSpend[today];
  const spentToday = life.money.some(e => e.day === today && e.kind === 'expense');

  return (
    <View style={m.stack}>
      <SubTitle>THIS MONTH</SubTitle>
      <View style={m.row}>
        <View style={{ flex: 1 }}><Text style={m.k}>SPENT</Text><Text style={[m.strong, { fontSize: 18 }, over && { color: Colors.wrong }]}>{CUR}{fmtMoney(spent)}</Text></View>
        <View style={{ flex: 1 }}><Text style={m.k}>INCOME</Text><Text style={[m.strong, { fontSize: 18 }]}>{CUR}{fmtMoney(income)}</Text></View>
        <View style={{ flex: 1 }}><Text style={m.k}>NET</Text><Text style={[m.strong, { fontSize: 18, color: income - spent >= 0 ? Colors.jade : Colors.wrong }]}>{income - spent < 0 ? '−' : ''}{CUR}{fmtMoney(Math.abs(income - spent))}</Text></View>
      </View>
      {t.monthlyBudget ? (
        <View style={{ gap: 6 }}>
          <View style={{ justifyContent: 'center' }}>
            <Bar pct={spent / t.monthlyBudget} color={over ? Colors.wrong : accent.color} height={12} />
            <View pointerEvents="none" style={{ position: 'absolute', top: -3, bottom: -3, width: 2, backgroundColor: Colors.borderStrong, left: `${Math.round(pace * 100)}%` as any }} />
          </View>
          <Text style={m.dim}>{CUR}{fmtMoney(spent)} of {CUR}{fmtMoney(t.monthlyBudget)} · {over ? `over pace by ${CUR}${fmtMoney(spent - allowed!)}` : `on pace (${CUR}${fmtMoney(allowed! - spent)} under)`}</Text>
          <Text style={m.dim}>You can spend about <Text style={m.strong}>{CUR}{fmtMoney(perDay ?? 0)}</Text> a day for the rest of the month.</Text>
        </View>
      ) : <Empty>Set a monthly budget below to track your pace.</Empty>}

      <SubTitle>ADD {flash ? `· ${flash}` : ''}</SubTitle>
      <View style={m.chips}>
        <Chip label="Expense" active={kind === 'expense'} color={accent.color} onPress={() => pickKind('expense')} />
        <Chip label="Income" active={kind === 'income'} color={accent.color} onPress={() => pickKind('income')} />
      </View>
      <Field label="AMOUNT" value={amount} onChangeText={setAmount} numeric suffix={CUR} placeholder="0" onSubmit={add} />
      <View style={m.chips}>{(kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map(c => <Chip key={c} label={c} active={cat === c} color={accent.color} onPress={() => setCat(c)} />)}</View>
      <Field label="NOTE (OPTIONAL)" value={note} onChangeText={setNote} placeholder="e.g. lunch" maxLength={120} onSubmit={add} />
      <View style={m.chips}>
        <Chip label="Today" active={when === 'today'} color={accent.color} onPress={() => setWhen('today')} />
        <Chip label="Yesterday" active={when === 'yesterday'} color={accent.color} onPress={() => setWhen('yesterday')} />
      </View>
      <ErrorText>{err}</ErrorText>
      <Btn label={`ADD ${kind.toUpperCase()}`} color={accent.color} onPress={add} />
      {!spentToday && <Btn ghost label={noSpend ? '✓ NO-SPEND DAY (TAP TO UNDO)' : 'MARK TODAY AS NO-SPEND'} onPress={() => setNoSpend(today, !noSpend)} />}

      <SubTitle>WHERE IT WENT</SubTitle>
      {cats.length === 0 ? <Empty>No spending logged this month.</Empty> : cats.map(([c, v]) => (
        <View key={c} style={{ gap: 3 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={m.strong}>{c}</Text><Text style={m.dim}>{CUR}{fmtMoney(v)} · {Math.round((v / spent) * 100)}%</Text></View>
          <Bar pct={v / cats[0][1]} color={accent.color} />
        </View>
      ))}

      <SubTitle>RECENT</SubTitle>
      <EntryList kinds={['expense', 'income']} accent={accent} empty="Nothing logged yet." />

      <TargetFields accent={accent} fields={[{ key: 'monthlyBudget', label: 'MONTHLY BUDGET', value: t.monthlyBudget ? String(t.monthlyBudget) : '', placeholder: 'e.g. 30000' }]}
        onSave={v => { setTargets({ monthlyBudget: v.monthlyBudget && v.monthlyBudget > 0 ? v.monthlyBudget : null }); return null; }} />
    </View>
  );
}

// ── Savings ─────────────────────────────────────────────────────────────────
export function SavingsModule({ accent }: { accent: Accent }) {
  const { life, today } = useLife();
  const { addMoney, setTargets } = useLifeStore.getState();
  const t = life.targets, saved = savedTotal(life);
  const [withdraw, setWithdraw] = useState(false);
  const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [err, setErr] = useState<string | null>(null); const [flash, setFlash] = useState<string | null>(null);
  const add = () => {
    const n = parseNum(amount);
    if (n === null || Number.isNaN(n) || n <= 0) return setErr('Enter an amount greater than 0.');
    const e = addMoney({ kind: 'saving', amount: withdraw ? -n : n, category: 'Savings', note, day: when === 'today' ? today : addDays(today, -1) });
    if (e) return setErr(e);
    setErr(null); setAmount(''); setNote(''); setFlash(`✓ ${withdraw ? 'Took out' : 'Saved'} ${CUR}${fmtMoney(n)}`); setTimeout(() => setFlash(null), 1800);
  };
  return (
    <View style={m.stack}>
      {t.savingsGoal ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><Text style={[m.big, { color: accent.dark, fontSize: 28 }]}>{CUR}{fmtMoney(saved)}</Text><Text style={m.dim}>of {CUR}{fmtMoney(t.savingsGoal)}</Text></View>
          <Bar pct={saved / t.savingsGoal} color={accent.color} height={12} />
          <Text style={m.dim}>{saved >= t.savingsGoal ? 'Goal reached! 🎉' : `${CUR}${fmtMoney(t.savingsGoal - saved)} to go`}</Text>
        </View>
      ) : <Text style={m.big}>{CUR}{fmtMoney(saved)}<Text style={m.dim}>  saved — set a goal below</Text></Text>}

      <SubTitle>MOVE MONEY {flash ? `· ${flash}` : ''}</SubTitle>
      <View style={m.chips}>
        <Chip label="Add to savings" active={!withdraw} color={accent.color} onPress={() => setWithdraw(false)} />
        <Chip label="Take out" active={withdraw} color={accent.color} onPress={() => setWithdraw(true)} />
      </View>
      <Field label="AMOUNT" value={amount} onChangeText={setAmount} numeric suffix={CUR} placeholder="0" onSubmit={add} />
      <Field label="NOTE (OPTIONAL)" value={note} onChangeText={setNote} maxLength={120} onSubmit={add} />
      <View style={m.chips}>
        <Chip label="Today" active={when === 'today'} color={accent.color} onPress={() => setWhen('today')} />
        <Chip label="Yesterday" active={when === 'yesterday'} color={accent.color} onPress={() => setWhen('yesterday')} />
      </View>
      <ErrorText>{err}</ErrorText>
      <Btn label={withdraw ? 'TAKE OUT' : 'ADD TO SAVINGS'} color={accent.color} onPress={add} />

      <SubTitle>HISTORY</SubTitle>
      <EntryList kinds={['saving']} accent={accent} empty="No savings moves yet." />

      <TargetFields accent={accent}
        fields={[
          { key: 'savingsGoal', label: 'SAVINGS GOAL', value: t.savingsGoal ? String(t.savingsGoal) : '', placeholder: 'e.g. 200000' },
          { key: 'savingsStart', label: 'ALREADY SAVED AT THE START', value: t.savingsStart ? String(t.savingsStart) : '', placeholder: '0' },
        ]}
        onSave={v => { setTargets({ savingsGoal: v.savingsGoal && v.savingsGoal > 0 ? v.savingsGoal : null, savingsStart: v.savingsStart ?? 0 }); return null; }} />
    </View>
  );
}
