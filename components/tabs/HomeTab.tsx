import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions, Platform } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, SectionTitle, Bar, Chip, ErrorText, Btn } from '../life/ui';
import Hero3D from '../hero3d/Hero3D';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { pickPortrait } from '../../lib/photo';
import { DOMAINS, DOMAIN_META, Domain, levelOf, levelProgress, TabTarget, daysBetween } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const DOMAIN_TAB: Record<Domain, TabTarget> = { language: 'thai', health: 'health', money: 'money', dogs: 'dogs' };

export default function HomeTab({ onGo }: { onGo: (t: TabTarget) => void }) {
  const { width } = useWindowDimensions();
  const heroW = Math.min(width - 32, 440);
  const heroH = Math.round(heroW * 1.1);
  const { life, today, stats, quests, streak, xp, level, levelPct, totalXp, score } = useLife();
  const setPortrait = useLifeStore(s => s.setPortrait);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  // Focus defaults to your weakest area until you pick one yourself.
  const [picked, setPicked] = useState<string | null>(null);
  const scored = stats.filter(x => x.score !== null);
  const weakest = scored.length ? scored.reduce((a, b) => (b.score! < a.score! ? b : a)) : stats[0];
  const focus = stats.find(x => x.id === picked) ?? weakest;
  const nextQuest = quests.find(q => !q.done && q.domain === focus.domain);
  const fm = DOMAIN_META[focus.domain];

  const changePhoto = async () => {
    setPhotoErr(null);
    try {
      const data = await pickPortrait();
      if (data) setPortrait(data);
    } catch (e: any) {
      setPhotoErr(e?.message ?? 'Could not use that photo.');
    }
  };

  const done = quests.filter(q => q.done).length;
  const t = life.targets;
  const todo: { label: string; run: () => void }[] = [];
  if (!life.portrait) todo.push({ label: '📷 Add your photo', run: changePhoto });
  if (!t.monthlyBudget) todo.push({ label: '💰 Set a monthly budget', run: () => onGo('money') });
  if (!t.savingsGoal) todo.push({ label: '🎯 Set a savings goal', run: () => onGo('money') });
  if (!life.dogs.length) todo.push({ label: '🐕 Add your dogs', run: () => onGo('dogs') });
  else if (!life.reminders.length) todo.push({ label: '🩺 Add vet reminders', run: () => onGo('dogs') });
  if (!t.weightGoalKg) todo.push({ label: '⚖️ Set a weight goal', run: () => onGo('health') });

  return (
    <Screen
      title="Status"
      subtitle={life.name ? `${life.name} · day ${daysBetween(life.createdDay, today) + 1}` : `Day ${daysBetween(life.createdDay, today) + 1} · your life, levelled up`}
      right={
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={s.gear} activeOpacity={0.7}>
          <Text style={s.gearText}>⚙︎</Text>
        </TouchableOpacity>
      }
    >
      <View style={[s.hero, Platform.OS === 'web' ? { boxShadow: `0 3px 0 0 ${Colors.borderStrong}` } as any : {}]}>
        <Hero3D
          width={heroW - 4}
          height={heroH}
          stats={stats}
          quests={quests}
          portrait={life.portrait}
          level={level}
          levelPct={levelPct}
          score={score}
          selectedId={focus.id}
          onSelect={setPicked}
          onOpen={id => { const st = stats.find(x => x.id === id); if (st) onGo(DOMAIN_TAB[st.domain]); }}
          onPortrait={changePhoto}
        />
      </View>

      <Card style={{ borderColor: fm.dark }}>
        <View style={s.focusRow}>
          <View style={[s.focusScore, { backgroundColor: fm.color }]}>
            <Text style={s.focusScoreText}>{focus.score ?? '–'}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.focusName, { color: fm.dark }]}>{fm.emoji}  {focus.label} · {focus.value}</Text>
            <Text style={s.focusHint}>{focus.hint}</Text>
          </View>
        </View>
        {nextQuest && <Text style={s.focusNext}>Next: {nextQuest.title}</Text>}
        {!picked && scored.length > 0 && <Text style={s.small}>Your weakest area this week — tap another label to look at it.</Text>}
        <Btn small label={`OPEN ${fm.label.toUpperCase()} ›`} color={fm.color} onPress={() => onGo(DOMAIN_TAB[focus.domain])} />
      </Card>
      <ErrorText>{photoErr}</ErrorText>

      <Card>
        <View style={s.levelRow}>
          <View style={s.lvBadge}><Text style={s.lvText}>LV {level}</Text></View>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={s.rowBetween}>
              <Text style={s.small}>{totalXp.toLocaleString()} XP total</Text>
              <Text style={s.small}>{Math.round(levelPct * 400)}/400</Text>
            </View>
            <Bar pct={levelPct} color={Colors.ember} height={10} />
          </View>
          <View style={s.streak} accessibilityLabel={`${streak} day streak`}>
            <Text style={s.streakText}>🔥 {streak}</Text>
          </View>
        </View>
      </Card>

      <View>
        <SectionTitle right={<Text style={s.small}>{done}/{quests.length} done</Text>}>TODAY’S QUESTS</SectionTitle>
        <Card style={{ marginTop: 8, gap: 0, paddingVertical: 6 }}>
          {quests.map((q, i) => {
            const m = DOMAIN_META[q.domain];
            return (
              <TouchableOpacity
                key={q.id}
                accessibilityRole="button"
                accessibilityLabel={`${q.title}. ${q.done ? 'Done' : 'Not done'}. ${q.progress}`}
                onPress={() => onGo(q.go)}
                activeOpacity={0.7}
                style={[s.quest, i > 0 && s.questDivider]}
              >
                <View style={[s.check, q.done && { backgroundColor: m.color, borderColor: Colors.borderStrong }]}>
                  {q.done && <Text style={s.checkMark}>✓</Text>}
                </View>
                <Text style={[s.questEmoji]}>{m.emoji}</Text>
                <Text style={[s.questTitle, q.done && s.questDone]} numberOfLines={2}>{q.title}</Text>
                <Text style={s.questProgress}>{q.progress}</Text>
              </TouchableOpacity>
            );
          })}
        </Card>
        <Text style={[s.small, { marginTop: 6, textAlign: 'center' }]}>
          A day counts toward your streak when you finish at least half of these.
        </Text>
      </View>

      {todo.length > 0 && (
        <View>
          <SectionTitle>SET UP</SectionTitle>
          <View style={s.chips}>
            {todo.map(x => <Chip key={x.label} label={x.label} active={false} onPress={x.run} />)}
          </View>
        </View>
      )}

      <View>
        <SectionTitle>LEVELS</SectionTitle>
        <View style={s.grid}>
          {DOMAINS.map(d => {
            const m = DOMAIN_META[d];
            return (
              <TouchableOpacity
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${m.label}, level ${levelOf(xp[d])}, ${xp[d]} XP`}
                onPress={() => onGo(DOMAIN_TAB[d])}
                activeOpacity={0.8}
                style={[s.domain, { backgroundColor: m.color + '26' }, Platform.OS === 'web' ? { boxShadow: `0 3px 0 0 ${Colors.borderStrong}` } as any : {}]}
              >
                <Text style={s.domainEmoji}>{m.emoji}</Text>
                <Text style={[s.domainName, { color: m.dark }]}>{m.label.toUpperCase()}</Text>
                <Text style={s.domainLv}>LV {levelOf(xp[d])}</Text>
                <Bar pct={levelProgress(xp[d])} color={m.color} />
                <Text style={s.small}>{xp[d]} XP</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { alignSelf: 'center', borderRadius: 18, borderWidth: 2, borderColor: Colors.borderStrong, overflow: 'hidden', backgroundColor: '#f3f2ee', marginBottom: 3 },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  focusScore: { width: 54, height: 54, borderRadius: 14, borderWidth: 2, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  focusScoreText: { color: Colors.onBrand, fontSize: 22, fontFamily: Fonts.hud },
  focusName: { fontSize: 12, fontFamily: Fonts.hud, letterSpacing: 1 },
  focusHint: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' },
  focusNext: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body },
  gear: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  gearText: { fontSize: 22, color: Colors.text },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lvBadge: { backgroundColor: Colors.ember, borderRadius: 10, borderWidth: 2, borderColor: Colors.borderStrong, paddingHorizontal: 10, paddingVertical: 8 },
  lvText: { color: Colors.onBrand, fontSize: 14, fontFamily: Fonts.hud },
  streak: { backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 2, borderColor: Colors.border, paddingHorizontal: 10, paddingVertical: 8 },
  streakText: { color: Colors.text, fontSize: 14, fontFamily: Fonts.hud },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  small: { color: Colors.textDim, fontSize: 11, fontFamily: Fonts.body },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  questDivider: { borderTopWidth: 1, borderTopColor: Colors.border },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: Colors.onBrand, fontSize: 14, fontWeight: '800' },
  questEmoji: { fontSize: 16 },
  questTitle: { flex: 1, color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' },
  questDone: { color: Colors.textMuted, textDecorationLine: 'line-through' },
  questProgress: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.hud },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  domain: { width: '47.5%', flexGrow: 1, borderRadius: 14, borderWidth: 2, borderColor: Colors.borderStrong, padding: 12, gap: 5, marginBottom: 3 },
  domainEmoji: { fontSize: 24 },
  domainName: { fontSize: 11, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  domainLv: { color: Colors.text, fontSize: 20, fontFamily: Fonts.hud },
});
