import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Chip, Field, Empty, ErrorText, BarChart, Bar, parseNum } from '../life/ui';
import { DayNav, SubTitle, useViewDay, weekLabel, mstyles as m, Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { addDays, eachDay, fmt1 } from '../../lib/life';

// A tracker you defined: log an amount per day, see the week, adjust the target.
export default function TrackerModule({ id, accent }: { id: string; accent: Accent }) {
  const { life, today, stats } = useLife();
  const { day } = useViewDay();
  const tr = life.trackers.find(t => t.id === id);
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [tTarget, setTTarget] = useState(''); const [tUnit, setTUnit] = useState('');
  const [tPeriod, setTPeriod] = useState<'day' | 'week'>('day'); const [tDir, setTDir] = useState<'atLeast' | 'atMost'>('atLeast');
  const [tErr, setTErr] = useState<string | null>(null); const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!tr) return;
    setTTarget(String(tr.target)); setTUnit(tr.unit); setTPeriod(tr.period); setTDir(tr.direction);
  }, [tr?.id, tr?.target, tr?.unit, tr?.period, tr?.direction]);
  if (!tr) return <Empty>This tracker no longer exists.</Empty>;

  const st = useLifeStore.getState();
  const stat = stats.find(x => x.id === `t:${tr.id}`);
  const cur = tr.log[day];
  const week = eachDay(addDays(today, -6), today);
  const weekSum = week.reduce((n, d) => n + (tr.log[d] ?? 0), 0);
  const parse = () => { const n = parseNum(amount); return n === null || Number.isNaN(n) || n < 0 || n > 1e6 ? null : n; };
  const bad = () => setErr('Enter a number (0 or more).');
  const quick = [1, 5, 10];
  const saveTarget = () => {
    const n = parseNum(tTarget);
    if (n === null || Number.isNaN(n) || n <= 0 || n > 1e6) return setTErr('The target must be a number above 0.');
    const e = st.updateTracker(tr.id, { target: n, unit: tUnit, period: tPeriod, direction: tDir });
    setTErr(e); if (!e) { setSaved(true); setTimeout(() => setSaved(false), 1500); }
  };
  return (
    <View style={m.stack}>
      <DayNav accent={accent} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={[m.big, { color: accent.dark }]}>{fmt1(cur ?? 0)}</Text>
        <Text style={m.dim}>{tr.unit} that day · {fmt1(weekSum)} in the last 7 days · {stat?.score != null ? `score ${stat.score}` : 'no score yet'}</Text>
      </View>
      {tr.period === 'day' && tr.direction === 'atLeast' && <Bar pct={(cur ?? 0) / tr.target} color={accent.color} height={10} />}
      <View style={[m.row, { alignItems: 'flex-end' }]}>
        <Field label={`AMOUNT${tr.unit ? ` (${tr.unit.toUpperCase()})` : ''}`} value={amount} onChangeText={v => { setAmount(v); setErr(null); }} numeric onSubmit={() => { const n = parse(); if (n === null) return bad(); st.logTracker(tr.id, day, (cur ?? 0) + n); setAmount(''); }} />
      </View>
      <View style={m.chips}>
        <Btn small label="ADD" accessibilityLabel="Add this amount to the day" color={accent.color} onPress={() => { const n = parse(); if (n === null) return bad(); st.logTracker(tr.id, day, (cur ?? 0) + n); setAmount(''); }} />
        <Btn small ghost label="SET TOTAL" accessibilityLabel="Set the day's total to this amount" onPress={() => { const n = parse(); if (n === null) return bad(); st.logTracker(tr.id, day, n); setAmount(''); }} />
        <Btn small ghost label="CLEAR DAY" onPress={() => st.logTracker(tr.id, day, null)} />
      </View>
      <View style={m.chips}>
        {quick.map(n => <Btn key={n} small label={`+${n}`} accessibilityLabel={`Add ${n}`} color={accent.color} onPress={() => st.logTracker(tr.id, day, (cur ?? 0) + n)} />)}
      </View>
      <ErrorText>{err}</ErrorText>
      <SubTitle>LAST 7 DAYS</SubTitle>
      <BarChart color={accent.color} goal={tr.period === 'day' ? tr.target : tr.target / 7} unit={tr.unit} data={week.map(d => ({ label: weekLabel(d), value: tr.log[d] || null, highlight: d === today }))} />
      <SubTitle>🎯 TARGET</SubTitle>
      <View style={m.chips}>
        <Chip label="At least" active={tDir === 'atLeast'} color={accent.color} onPress={() => setTDir('atLeast')} />
        <Chip label="No more than" active={tDir === 'atMost'} color={accent.color} onPress={() => setTDir('atMost')} />
        <Chip label="per day" active={tPeriod === 'day'} color={accent.color} onPress={() => setTPeriod('day')} />
        <Chip label="per week" active={tPeriod === 'week'} color={accent.color} onPress={() => setTPeriod('week')} />
      </View>
      <View style={m.row}>
        <Field label="TARGET" value={tTarget} onChangeText={setTTarget} numeric />
        <Field label="UNIT" value={tUnit} onChangeText={setTUnit} maxLength={12} placeholder="e.g. min" />
      </View>
      <ErrorText>{tErr}</ErrorText>
      <Btn label={saved ? '✓ SAVED' : 'SAVE TARGET'} color={accent.color} onPress={saveTarget} />
    </View>
  );
}
