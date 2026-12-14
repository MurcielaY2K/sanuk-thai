import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import { Btn, Field, ErrorText, Bar, parseNum } from '../life/ui';
import { SubTitle, mstyles as m, Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { Colors } from '../../constants/colors';

export default function ThaiModule({ accent }: { accent: Accent }) {
  const { life, stats } = useLife();
  const t = life.targets;
  const lessons = stats.find(x => x.id === 'lessons'), words = stats.find(x => x.id === 'words');
  const [xp, setXp] = useState(String(t.thaiXpPerDay));
  const [goal, setGoal] = useState(String(t.wordGoal));
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setXp(String(t.thaiXpPerDay)); setGoal(String(t.wordGoal)); }, [t.thaiXpPerDay, t.wordGoal]);
  const save = () => {
    const a = parseNum(xp), b = parseNum(goal);
    if (a === null || Number.isNaN(a) || a < 5 || a > 500) return setErr('Daily XP should be 5–500.');
    if (b === null || Number.isNaN(b) || b < 10 || b > 5000) return setErr('Word goal should be 10–5000.');
    setErr(null); useLifeStore.getState().setTargets({ thaiXpPerDay: Math.round(a), wordGoal: Math.round(b) });
    setSaved(true); setTimeout(() => setSaved(false), 1500);
  };
  return (
    <View style={m.stack}>
      <Btn label="OPEN THAI STUDY ›" color={accent.color} onPress={() => router.push('/thai')} />
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={m.k}>LESSONS · LAST 7 DAYS</Text><Text style={m.strong}>{lessons?.score ?? '–'}</Text>
        </View>
        <Bar pct={(lessons?.score ?? 0) / 100} color={accent.color} />
        <Text style={m.dim}>{lessons?.value} today · {lessons?.hint}</Text>
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={m.k}>WORDS MASTERED</Text><Text style={m.strong}>{words?.value}</Text>
        </View>
        <Bar pct={(words?.score ?? 0) / 100} color={Colors.mint} />
      </View>
      <SubTitle>🎯 TARGETS</SubTitle>
      <View style={m.row}>
        <Field label="XP / DAY" value={xp} onChangeText={setXp} numeric />
        <Field label="WORDS TO MASTER" value={goal} onChangeText={setGoal} numeric />
      </View>
      <ErrorText>{err}</ErrorText>
      <Btn label={saved ? '✓ SAVED' : 'SAVE THAI TARGETS'} color={accent.color} onPress={save} />
    </View>
  );
}
