import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Screen, Card, SectionTitle, Btn, Chip, Field, Stepper, BarChart, Empty, ErrorText, Bar, parseNum } from '../life/ui';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { DOMAIN_META, addDays, eachDay, parseDay, dailyMoveTarget, fmt1, HEAVY_DAY_DRINKS } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const M = DOMAIN_META.health;
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function HealthTab() {
  const { life, today, stats } = useLife();
  const { logHealth, addHealth, setTargets } = useLifeStore.getState();
  const t = life.targets;
  // Which day you are logging for: today by default, or any earlier day you
  // want to fix or fill in (up to a year back).
  const [back, setBack] = useState(0);
  const day = addDays(today, -back);
  const h = life.health[day] ?? {};
  const dayLabel = back === 0 ? 'Today' : back === 1 ? 'Yesterday'
    : parseDay(day).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
  const canBack = back < 365 && addDays(day, -1) >= addDays(life.createdDay, -365);

  // ── sleep draft (committed with the button) ────────────────────────────
  const [sleep, setSleep] = useState(h.sleepH ?? t.sleepHours);
  useEffect(() => { setSleep(h.sleepH ?? t.sleepHours); }, [day, h.sleepH, t.sleepHours]);

  // ── weight draft ───────────────────────────────────────────────────────
  const [weight, setWeight] = useState(h.weightKg !== undefined ? String(h.weightKg) : '');
  const [weightErr, setWeightErr] = useState<string | null>(null);
  useEffect(() => { setWeight(h.weightKg !== undefined ? String(h.weightKg) : ''); setWeightErr(null); }, [day, h.weightKg]);
  const saveWeight = () => {
    const n = parseNum(weight);
    if (n === null || Number.isNaN(n) || n < 20 || n > 400) return setWeightErr('Enter your weight in kg (20–400).');
    setWeightErr(null);
    logHealth(day, { weightKg: Math.round(n * 10) / 10 });
  };

  // ── targets draft ──────────────────────────────────────────────────────
  const [tSleep, setTSleep] = useState(String(t.sleepHours));
  const [tMove, setTMove] = useState(String(t.workoutMinPerWeek));
  const [tAlc, setTAlc] = useState(String(t.alcoholMaxWeek));
  const [tWeight, setTWeight] = useState(t.weightGoalKg ? String(t.weightGoalKg) : '');
  const [tErr, setTErr] = useState<string | null>(null);
  const [tSaved, setTSaved] = useState(false);
  const saveTargets = () => {
    const sl = parseNum(tSleep), mv = parseNum(tMove), al = parseNum(tAlc), wg = parseNum(tWeight);
    if (sl === null || Number.isNaN(sl) || sl < 3 || sl > 14) return setTErr('Sleep target should be 3–14 hours.');
    if (mv === null || Number.isNaN(mv) || mv < 10 || mv > 2000) return setTErr('Weekly activity should be 10–2000 minutes.');
    if (al === null || Number.isNaN(al) || al < 0 || al > 100) return setTErr('Alcohol limit should be 0–100 drinks a week.');
    if (wg !== null && (Number.isNaN(wg) || wg < 20 || wg > 400)) return setTErr('Weight goal should be 20–400 kg, or empty.');
    setTErr(null);
    setTargets({ sleepHours: sl, workoutMinPerWeek: Math.round(mv), alcoholMaxWeek: Math.round(al * 10) / 10, weightGoalKg: wg });
    setTSaved(true);
    setTimeout(() => setTSaved(false), 1500);
  };

  // ── week data ──────────────────────────────────────────────────────────
  const week = eachDay(addDays(today, -6), today);
  const lab = (d: string) => WD[parseDay(d).getDay()];
  const sleepStat = stats.find(x => x.id === 'sleep')!;
  const moveStat = stats.find(x => x.id === 'move')!;
  const weekMin = week.reduce((n, d) => n + (life.health[d]?.workoutMin ?? 0), 0);
  const drinks7 = week.reduce((n, d) => n + (life.health[d]?.alcohol ?? 0), 0);
  const freeDays = week.filter(d => (life.health[d]?.alcohol ?? 0) === 0).length;
  const heavy = week.filter(d => (life.health[d]?.alcohol ?? 0) >= HEAVY_DAY_DRINKS).length;
  const alcStat = stats.find(x => x.id === 'alcohol')!;
  const addDrink = (n: number) => logHealth(day, { alcohol: Math.max(0, Math.round(((h.alcohol ?? 0) + n) * 10) / 10) });

  // ── weight history ─────────────────────────────────────────────────────
  const weights = Object.entries(life.health)
    .filter(([, v]) => v.weightKg !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, v]) => ({ day: d, kg: v.weightKg! }));
  const latest = weights[weights.length - 1];
  const first = weights[0];
  const goal = t.weightGoalKg;

  return (
    <Screen title="Health" emoji={M.emoji} color={M.dark} subtitle={`Sleep ${sleepStat.score ?? '–'} · Move ${moveStat.score ?? '–'} · this week`}>
      {/* WHICH DAY */}
      <Card style={{ paddingVertical: 10 }}>
        <View style={s.dayRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => canBack && setBack(b => b + 1)} disabled={!canBack} style={[s.dayBtn, !canBack && { opacity: 0.3 }]} activeOpacity={0.7}>
            <Text style={s.dayArrow}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.dayName} accessibilityLiveRegion="polite">{dayLabel}</Text>
            <Text style={s.dim}>{day}{back > 0 ? ' · editing a past day' : ''}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next day" onPress={() => back > 0 && setBack(b => b - 1)} disabled={back === 0} style={[s.dayBtn, back === 0 && { opacity: 0.3 }]} activeOpacity={0.7}>
            <Text style={s.dayArrow}>›</Text>
          </TouchableOpacity>
        </View>
        {back > 0 && <Btn small ghost label="BACK TO TODAY" onPress={() => setBack(0)} />}
      </Card>

      {/* SLEEP */}
      <Card>
        <SectionTitle right={h.sleepH !== undefined ? <Text style={s.ok}>✓ logged</Text> : undefined}>😴 SLEEP — {back === 0 ? 'LAST NIGHT' : `NIGHT BEFORE ${dayLabel.toUpperCase()}`}</SectionTitle>
        <Stepper label="HOURS" value={sleep} onChange={setSleep} step={0.25} min={0} max={16} decimals={2} unit="h" color={M.dark} />
        <Btn label={h.sleepH !== undefined ? 'UPDATE SLEEP' : 'LOG SLEEP'} color={M.color} onPress={() => logHealth(day, { sleepH: sleep })} />
      </Card>

      {/* MOVE */}
      <Card>
        <SectionTitle right={<Text style={s.dim}>goal {dailyMoveTarget(t)}/day · {t.workoutMinPerWeek}/week</Text>}>🏃 ACTIVE MINUTES</SectionTitle>
        <View style={s.bigRow}>
          <Text style={[s.big, { color: M.dark }]}>{h.workoutMin ?? 0}</Text>
          <Text style={s.dim}>min {back === 0 ? 'today' : 'that day'} · {weekMin} in the last 7 days</Text>
        </View>
        <Bar pct={(h.workoutMin ?? 0) / dailyMoveTarget(t)} color={M.color} height={10} />
        <View style={s.quick}>
          {[10, 20, 30, 60].map(n => <Btn key={n} small label={`+${n}`} accessibilityLabel={`Add ${n} minutes`} color={M.color} onPress={() => addHealth(day, 'workoutMin', n)} />)}
          <Btn small ghost label="UNDO 10" accessibilityLabel="Remove 10 minutes" onPress={() => addHealth(day, 'workoutMin', -10)} />
        </View>
      </Card>

      {/* MOOD */}
      <Card>
        <SectionTitle>🙂 MOOD</SectionTitle>
        <View style={s.moodRow}>
          {MOODS.map((m, i) => (
            <TouchableOpacity
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Mood ${i + 1} of 5`}
              accessibilityState={{ selected: h.mood === i + 1 }}
              aria-selected={h.mood === i + 1}
              onPress={() => logHealth(day, { mood: i + 1 })}
              style={[s.mood, h.mood === i + 1 && { backgroundColor: M.color, borderColor: Colors.borderStrong }]}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 24 }}>{m}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* ALCOHOL */}
      <Card>
        <SectionTitle right={<Text style={[s.dim, alcStat.score !== null && alcStat.score < 60 && { color: Colors.wrong, fontWeight: '700' }]}>{alcStat.score === null ? '' : `score ${alcStat.score}`}</Text>}>🍺 ALCOHOL</SectionTitle>
        <Text style={s.dim}>
          Only log the days you drink — a day with nothing logged counts as alcohol-free.
        </Text>
        <Stepper label={back === 0 ? 'STANDARD DRINKS TODAY' : 'STANDARD DRINKS THAT DAY'} value={h.alcohol ?? 0} onChange={v => logHealth(day, { alcohol: v })} step={0.5} min={0} max={40} decimals={1} color={Colors.wrong} />
        <View style={s.quick}>
          <Btn small label="+ BEER" accessibilityLabel="Add a beer" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.3)} />
          <Btn small label="+ WINE" accessibilityLabel="Add a glass of wine" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.4)} />
          <Btn small label="+ SPIRIT" accessibilityLabel="Add a shot of spirits" color={Colors.goldDeep + '55'} onPress={() => addDrink(1.3)} />
          <Btn small ghost label="UNDO" accessibilityLabel="Remove one drink" onPress={() => addDrink(-1)} />
        </View>
        <View style={s.cols3}>
          <View style={{ flex: 1, gap: 2 }}><Text style={s.k}>LAST 7 DAYS</Text><Text style={[s.v, drinks7 > t.alcoholMaxWeek && { color: Colors.wrong }]}>{fmt1(drinks7)} <Text style={s.dim}>/ {t.alcoholMaxWeek}</Text></Text></View>
          <View style={{ flex: 1, gap: 2 }}><Text style={s.k}>FREE DAYS</Text><Text style={s.v}>{freeDays} <Text style={s.dim}>/ 7</Text></Text></View>
          <View style={{ flex: 1, gap: 2 }}><Text style={s.k}>HEAVY DAYS</Text><Text style={[s.v, heavy > 0 && { color: Colors.wrong }]}>{heavy}</Text></View>
        </View>
        <Bar pct={drinks7 / Math.max(1, t.alcoholMaxWeek)} color={drinks7 > t.alcoholMaxWeek ? Colors.wrong : M.color} height={10} />
        <Text style={s.fine}>1 standard drink = 10 g of pure alcohol: about a 330 ml beer, a 150 ml glass of wine or a 40 ml shot (each ≈ 1.3). {HEAVY_DAY_DRINKS}+ in one day counts as heavy.</Text>
      </Card>

      {/* WEIGHT */}
      <Card>
        <SectionTitle>⚖️ WEIGHT</SectionTitle>
        <View style={s.weightRow}>
          <Field label={back === 0 ? 'TODAY' : 'THAT DAY'} value={weight} onChangeText={setWeight} numeric suffix="kg" placeholder={latest ? String(latest.kg) : '0.0'} onSubmit={saveWeight} />
          <View style={{ paddingTop: 18 }}><Btn small label="SAVE" color={M.color} onPress={saveWeight} /></View>
        </View>
        <ErrorText>{weightErr}</ErrorText>
        {latest ? (
          <View style={{ gap: 4 }}>
            <Text style={s.line}>
              Latest <Text style={s.strong}>{latest.kg} kg</Text>
              {goal ? <Text> · goal <Text style={s.strong}>{goal} kg</Text> · {Math.abs(latest.kg - goal) < 0.05 ? 'there! 🎯' : `${Math.abs(latest.kg - goal).toFixed(1)} kg to ${latest.kg > goal ? 'lose' : 'gain'}`}</Text> : null}
            </Text>
            {first && goal && first.kg !== goal && weights.length > 1 ? (
              <Bar pct={Math.min(1, Math.max(0, (first.kg - latest.kg) / (first.kg - goal)))} color={M.color} />
            ) : null}
            {weights.slice(-6).reverse().map((w, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? w.kg - prev.kg : null;
              return (
                <View key={w.day} style={s.histRow}>
                  <Text style={s.dim}>{w.day}</Text>
                  <Text style={s.strong}>{w.kg} kg</Text>
                  <Text style={[s.dim, diff !== null && { color: diff <= 0 ? Colors.jade : Colors.textDim }]}>{diff === null ? '' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`}</Text>
                </View>
              );
            })}
          </View>
        ) : <Empty>No weigh-ins yet.</Empty>}
      </Card>

      {/* WEEK */}
      <Card>
        <SectionTitle>LAST 7 DAYS</SectionTitle>
        <Text style={s.chartTitle}>Sleep (h) — dashed line is your goal</Text>
        <BarChart color={M.color} goal={t.sleepHours} unit="h"
          data={week.map(d => ({ label: lab(d), value: life.health[d]?.sleepH ?? null, highlight: d === today }))} />
        <Text style={s.chartTitle}>Active minutes</Text>
        <BarChart color={Colors.ember} goal={dailyMoveTarget(t)} unit="min"
          data={week.map(d => ({ label: lab(d), value: life.health[d]?.workoutMin ?? null, highlight: d === today }))} />
        <Text style={s.chartTitle}>Standard drinks — dashed line is your weekly limit spread over 7 days</Text>
        <BarChart color={Colors.wrong} goal={t.alcoholMaxWeek / 7} unit="drinks"
          data={week.map(d => ({ label: lab(d), value: life.health[d]?.alcohol || null, highlight: d === today }))} />
      </Card>

      {/* TARGETS */}
      <Card>
        <SectionTitle>🎯 TARGETS</SectionTitle>
        <View style={s.twoCol}>
          <Field label="SLEEP / NIGHT" value={tSleep} onChangeText={setTSleep} numeric suffix="h" />
          <Field label="ACTIVE / WEEK" value={tMove} onChangeText={setTMove} numeric suffix="min" />
        </View>
        <View style={s.twoCol}>
          <Field label="ALCOHOL MAX / WEEK" value={tAlc} onChangeText={setTAlc} numeric suffix="drinks" />
          <Field label="WEIGHT GOAL" value={tWeight} onChangeText={setTWeight} numeric suffix="kg" placeholder="optional" />
        </View>
        <ErrorText>{tErr}</ErrorText>
        <Btn label={tSaved ? '✓ SAVED' : 'SAVE TARGETS'} color={M.color} onPress={saveTargets} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  ok: { color: Colors.jade, fontSize: 11, fontFamily: Fonts.hud },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body },
  strong: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  line: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  big: { fontSize: 40, fontFamily: Fonts.hud },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  moodRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  mood: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.bg },
  weightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  histRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, borderTopWidth: 1, borderTopColor: Colors.border },
  chartTitle: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, marginTop: 4 },
  twoCol: { flexDirection: 'row', gap: 10 },
  cols3: { flexDirection: 'row', gap: 8 },
  k: { color: Colors.textDim, fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  v: { color: Colors.text, fontSize: 20, fontFamily: Fonts.hud },
  fine: { color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.body, lineHeight: 15 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  dayArrow: { fontSize: 26, color: Colors.text, lineHeight: 30 },
  dayName: { color: Colors.text, fontSize: 18, fontFamily: Fonts.display, fontWeight: '700' },
});
