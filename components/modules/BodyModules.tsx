import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Btn, Field, Stepper, BarChart, Empty, ErrorText, Bar, parseNum } from '../life/ui';
import { DayNav, SubTitle, useViewDay, weekLabel, mstyles as m, Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { addDays, eachDay, dailyMoveTarget, fmt1, HEAVY_DAY_DRINKS } from '../../lib/life';
import { Colors } from '../../constants/colors';

const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

// A one-field "target" editor shared by the body modules.
function TargetRow({ label, suffix, value, accent, validate, onSave, placeholder }: {
  label: string; suffix?: string; value: string; accent: Accent; placeholder?: string;
  validate: (n: number | null) => string | null; onSave: (n: number | null) => void;
}) {
  const [v, setV] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setV(value); }, [value]);
  const save = () => {
    const n = parseNum(v);
    if (Number.isNaN(n)) return setErr('Use a plain number.');
    const e = validate(n);
    if (e) return setErr(e);
    setErr(null); onSave(n); setSaved(true); setTimeout(() => setSaved(false), 1500);
  };
  return (
    <View style={{ gap: 8 }}>
      <SubTitle>🎯 TARGET</SubTitle>
      <View style={[m.row, { alignItems: 'flex-end' }]}>
        <Field label={label} value={v} onChangeText={setV} numeric suffix={suffix} placeholder={placeholder} onSubmit={save} />
        <Btn small label={saved ? '✓ SAVED' : 'SAVE'} color={accent.color} accessibilityLabel={`Save ${label.toLowerCase()}`} onPress={save} />
      </View>
      <ErrorText>{err}</ErrorText>
    </View>
  );
}

// ── Sleep ───────────────────────────────────────────────────────────────────
export function SleepModule({ accent }: { accent: Accent }) {
  const { life, today } = useLife();
  const { day, back } = useViewDay();
  const { logHealth, setTargets } = useLifeStore.getState();
  const h = life.health[day] ?? {};
  const t = life.targets;
  const [sleep, setSleep] = useState(h.sleepH ?? t.sleepHours);
  useEffect(() => { setSleep(h.sleepH ?? t.sleepHours); }, [day, h.sleepH, t.sleepHours]);
  const week = eachDay(addDays(today, -6), today);
  return (
    <View style={m.stack}>
      <DayNav accent={accent} />
      <Stepper label={back === 0 ? 'LAST NIGHT' : 'THE NIGHT BEFORE'} value={sleep} onChange={setSleep} step={0.25} min={0} max={16} decimals={2} unit="h" color={accent.dark} />
      <Btn label={h.sleepH !== undefined ? 'UPDATE SLEEP' : 'LOG SLEEP'} color={accent.color} onPress={() => logHealth(day, { sleepH: sleep })} />
      {h.sleepH !== undefined && <Text style={m.ok}>✓ {h.sleepH}h logged for {day}</Text>}
      <SubTitle>LAST 7 DAYS — DASHED LINE IS YOUR GOAL</SubTitle>
      <BarChart color={accent.color} goal={t.sleepHours} unit="h" data={week.map(d => ({ label: weekLabel(d), value: life.health[d]?.sleepH ?? null, highlight: d === today }))} />
      <TargetRow label="SLEEP / NIGHT" suffix="h" value={String(t.sleepHours)} accent={accent}
        validate={n => (n === null || n < 3 || n > 14 ? 'Sleep target should be 3–14 hours.' : null)} onSave={n => setTargets({ sleepHours: n! })} />
    </View>
  );
}

// ── Activity ────────────────────────────────────────────────────────────────
export function MoveModule({ accent }: { accent: Accent }) {
  const { life, today } = useLife();
  const { day } = useViewDay();
  const { addHealth, setTargets } = useLifeStore.getState();
  const h = life.health[day] ?? {};
  const t = life.targets;
  const week = eachDay(addDays(today, -6), today);
  const weekMin = week.reduce((n, d) => n + (life.health[d]?.workoutMin ?? 0), 0);
  return (
    <View style={m.stack}>
      <DayNav accent={accent} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={[m.big, { color: accent.dark }]}>{h.workoutMin ?? 0}</Text>
        <Text style={m.dim}>min that day · {weekMin} in the last 7 days · goal {dailyMoveTarget(t)}/day</Text>
      </View>
      <Bar pct={(h.workoutMin ?? 0) / dailyMoveTarget(t)} color={accent.color} height={10} />
      <View style={m.chips}>
        {[10, 20, 30, 60].map(n => <Btn key={n} small label={`+${n}`} accessibilityLabel={`Add ${n} minutes`} color={accent.color} onPress={() => addHealth(day, 'workoutMin', n)} />)}
        <Btn small ghost label="UNDO 10" accessibilityLabel="Remove 10 minutes" onPress={() => addHealth(day, 'workoutMin', -10)} />
      </View>
      <SubTitle>ACTIVE MINUTES, LAST 7 DAYS</SubTitle>
      <BarChart color={Colors.ember} goal={dailyMoveTarget(t)} unit="min" data={week.map(d => ({ label: weekLabel(d), value: life.health[d]?.workoutMin ?? null, highlight: d === today }))} />
      <TargetRow label="ACTIVE MINUTES / WEEK" suffix="min" value={String(t.workoutMinPerWeek)} accent={accent}
        validate={n => (n === null || n < 10 || n > 2000 ? 'Weekly activity should be 10–2000 minutes.' : null)} onSave={n => setTargets({ workoutMinPerWeek: Math.round(n!) })} />
    </View>
  );
}

// ── Alcohol ─────────────────────────────────────────────────────────────────
export function AlcoholModule({ accent }: { accent: Accent }) {
  const { life, today, stats } = useLife();
  const { day, back } = useViewDay();
  const { logHealth, setTargets } = useLifeStore.getState();
  const h = life.health[day] ?? {};
  const t = life.targets;
  const week = eachDay(addDays(today, -6), today);
  const drinks7 = week.reduce((n, d) => n + (life.health[d]?.alcohol ?? 0), 0);
  const freeDays = week.filter(d => (life.health[d]?.alcohol ?? 0) === 0).length;
  const heavy = week.filter(d => (life.health[d]?.alcohol ?? 0) >= HEAVY_DAY_DRINKS).length;
  const score = stats.find(x => x.id === 'alcohol')?.score ?? null;
  const addDrink = (n: number) => logHealth(day, { alcohol: Math.max(0, Math.round(((h.alcohol ?? 0) + n) * 10) / 10) });
  return (
    <View style={m.stack}>
      <Text style={m.dim}>Only log the days you drink — a day with nothing logged counts as alcohol-free. Drinking earns no XP.</Text>
      <DayNav accent={accent} />
      <Stepper label={back === 0 ? 'STANDARD DRINKS TODAY' : 'STANDARD DRINKS THAT DAY'} value={h.alcohol ?? 0} onChange={v => logHealth(day, { alcohol: v })} step={0.5} min={0} max={40} decimals={1} color={Colors.wrong} />
      <View style={m.chips}>
        <Btn small label="+ BEER" accessibilityLabel="Add a beer" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.3)} />
        <Btn small label="+ WINE" accessibilityLabel="Add a glass of wine" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.4)} />
        <Btn small label="+ SPIRIT" accessibilityLabel="Add a shot of spirits" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.3)} />
        <Btn small ghost label="UNDO" accessibilityLabel="Remove one drink" onPress={() => addDrink(-1)} />
      </View>
      <View style={m.row}>
        <View style={{ flex: 1, gap: 2 }}><Text style={m.k}>LAST 7 DAYS</Text><Text style={[m.strong, { fontSize: 18 }, drinks7 > t.alcoholMaxWeek && { color: Colors.wrong }]}>{fmt1(drinks7)} <Text style={m.dim}>/ {t.alcoholMaxWeek}</Text></Text></View>
        <View style={{ flex: 1, gap: 2 }}><Text style={m.k}>FREE DAYS</Text><Text style={[m.strong, { fontSize: 18 }]}>{freeDays} <Text style={m.dim}>/ 7</Text></Text></View>
        <View style={{ flex: 1, gap: 2 }}><Text style={m.k}>HEAVY DAYS</Text><Text style={[m.strong, { fontSize: 18 }, heavy > 0 && { color: Colors.wrong }]}>{heavy}</Text></View>
      </View>
      <Bar pct={drinks7 / Math.max(1, t.alcoholMaxWeek)} color={drinks7 > t.alcoholMaxWeek ? Colors.wrong : accent.color} height={10} />
      {score !== null && <Text style={m.dim}>Score {score}{heavy > 0 ? ' (capped at 60 by a heavy day)' : ''}</Text>}
      <SubTitle>DRINKS PER DAY — DASHED LINE IS THE LIMIT SPREAD OVER 7 DAYS</SubTitle>
      <BarChart color={Colors.wrong} goal={t.alcoholMaxWeek / 7} unit="drinks" data={week.map(d => ({ label: weekLabel(d), value: life.health[d]?.alcohol || null, highlight: d === today }))} />
      <Text style={m.fine}>1 standard drink = 10 g of pure alcohol: about a 330 ml beer, a 150 ml glass of wine or a 40 ml shot (each ≈ 1.3). {HEAVY_DAY_DRINKS}+ in one day counts as heavy.</Text>
      <TargetRow label="MAX DRINKS / WEEK" suffix="drinks" value={String(t.alcoholMaxWeek)} accent={accent}
        validate={n => (n === null || n < 0 || n > 100 ? 'Alcohol limit should be 0–100 drinks a week.' : null)} onSave={n => setTargets({ alcoholMaxWeek: Math.round(n! * 10) / 10 })} />
    </View>
  );
}

// ── Weight ──────────────────────────────────────────────────────────────────
export function WeightModule({ accent }: { accent: Accent }) {
  const { life } = useLife();
  const { day, back } = useViewDay();
  const { logHealth, setTargets } = useLifeStore.getState();
  const h = life.health[day] ?? {};
  const t = life.targets;
  const [weight, setWeight] = useState(h.weightKg !== undefined ? String(h.weightKg) : '');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setWeight(h.weightKg !== undefined ? String(h.weightKg) : ''); setErr(null); }, [day, h.weightKg]);
  const save = () => {
    const n = parseNum(weight);
    if (n === null || Number.isNaN(n) || n < 20 || n > 400) return setErr('Enter your weight in kg (20–400).');
    setErr(null); logHealth(day, { weightKg: Math.round(n * 10) / 10 });
  };
  const weights = Object.entries(life.health).filter(([, v]) => v.weightKg !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, v]) => ({ day: d, kg: v.weightKg! }));
  const latest = weights[weights.length - 1], first = weights[0], goal = t.weightGoalKg;
  return (
    <View style={m.stack}>
      <DayNav accent={accent} />
      <View style={[m.row, { alignItems: 'flex-end' }]}>
        <Field label={back === 0 ? 'TODAY' : 'THAT DAY'} value={weight} onChangeText={setWeight} numeric suffix="kg" placeholder={latest ? String(latest.kg) : '0.0'} onSubmit={save} />
        <Btn small label="SAVE" color={accent.color} onPress={save} accessibilityLabel="Save weight" />
      </View>
      <ErrorText>{err}</ErrorText>
      {latest ? (
        <View style={{ gap: 4 }}>
          <Text style={m.dim}>
            Latest <Text style={m.strong}>{latest.kg} kg</Text>
            {goal ? <Text> · goal <Text style={m.strong}>{goal} kg</Text> · {Math.abs(latest.kg - goal) < 0.05 ? 'there! 🎯' : `${Math.abs(latest.kg - goal).toFixed(1)} kg to ${latest.kg > goal ? 'lose' : 'gain'}`}</Text> : null}
          </Text>
          {first && goal && first.kg !== goal && weights.length > 1 ? <Bar pct={Math.min(1, Math.max(0, (first.kg - latest.kg) / (first.kg - goal)))} color={accent.color} /> : null}
          {weights.slice(-6).reverse().map((w, i, arr) => {
            const prev = arr[i + 1], diff = prev ? w.kg - prev.kg : null;
            return (
              <View key={w.day} style={[{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }, m.divider]}>
                <Text style={m.dim}>{w.day}</Text><Text style={m.strong}>{w.kg} kg</Text>
                <Text style={[m.dim, diff !== null && { color: diff <= 0 ? Colors.jade : Colors.textDim }]}>{diff === null ? '' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`}</Text>
              </View>
            );
          })}
        </View>
      ) : <Empty>No weigh-ins yet.</Empty>}
      <TargetRow label="WEIGHT GOAL" suffix="kg" value={t.weightGoalKg ? String(t.weightGoalKg) : ''} placeholder="optional" accent={accent}
        validate={n => (n !== null && (n < 20 || n > 400) ? 'Weight goal should be 20–400 kg, or empty.' : null)} onSave={n => setTargets({ weightGoalKg: n })} />
    </View>
  );
}

// ── Mood ────────────────────────────────────────────────────────────────────
export function MoodModule({ accent }: { accent: Accent }) {
  const { life } = useLife();
  const { day } = useViewDay();
  const h = life.health[day] ?? {};
  return (
    <View style={m.stack}>
      <DayNav accent={accent} />
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
        {MOODS.map((e, i) => (
          <TouchableOpacity
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`Mood ${i + 1} of 5`}
            accessibilityState={{ selected: h.mood === i + 1 }}
            aria-selected={h.mood === i + 1}
            onPress={() => useLifeStore.getState().logHealth(day, { mood: i + 1 })}
            style={[{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.card }, h.mood === i + 1 && { backgroundColor: accent.color, borderColor: Colors.borderStrong }]}
            activeOpacity={0.8}
          >
            <Text style={{ fontSize: 24 }}>{e}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
