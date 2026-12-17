import { RepeatTick } from '../modules/TasksSection';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions, Platform } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, SectionTitle, Bar, Chip, Btn, Field, ErrorText } from '../life/ui';
import Hero3D from '../hero3d/Hero3D';
import type { HeroStat } from '../hero3d/HeroScene';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { pickPortrait } from '../../lib/photo';
import { ATTRS, ATTR_BY_ID, AttrId, daysBetween, docNotices, orderedQuests } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

let lastView: 'today' | 'status' = 'today';   // remembered while you move between tabs

export default function HomeTab({ onGo }: { onGo: (a: AttrId) => void }) {
  const { width } = useWindowDimensions();
  const heroW = Math.min(width - 32, 440);
  const heroH = Math.round(heroW * 1.1);
  const { life, today, attrs, quests, streak, level, levelPct, totalXp, score } = useLife();
  const st = useLifeStore.getState();
  const [view, setViewState] = useState<'today' | 'status'>(lastView);
  const setView = (v: 'today' | 'status') => { lastView = v; setViewState(v); };
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<AttrId | null>(null);
  const [newTask, setNewTask] = useState('');
  const [newRepeat, setNewRepeat] = useState(false);
  const [newAttr, setNewAttr] = useState<AttrId | null>(null);
  const [taskErr, setTaskErr] = useState<string | null>(null);

  const changePhoto = async () => {
    setPhotoErr(null);
    try { const d = await pickPortrait(); if (d) st.setPortrait(d); }
    catch (e: any) { setPhotoErr(e?.message ?? 'Could not use that photo.'); }
  };

  // Focus defaults to your weakest scored attribute until you pick one yourself.
  const scored = attrs.filter(a => a.score !== null);
  const weakest = scored.length ? scored.reduce((a, b) => (b.score! < a.score! ? b : a)) : attrs[0];
  const focus = attrs.find(a => a.attr.id === picked) ?? weakest;
  const fa = focus.attr;
  const openTask = quests.find(q => !q.done && q.attr === fa.id);
  const notices = docNotices(life, today);

  const nodes: HeroStat[] = attrs.map(a => ({
    id: a.attr.id,
    label: a.attr.label.toUpperCase(),
    value: `LV ${a.level}${a.tasks.total ? ` · ${a.tasks.done}/${a.tasks.total}` : ''}`,
    hint: a.attr.blurb,
    score: a.score,
    color: a.attr.color,
    dark: a.attr.dark,
    aria: `${a.attr.label}: level ${a.level}, ${a.score === null ? 'no score yet' : `score ${a.score} out of 100`}${a.tasks.total ? `, ${a.tasks.done} of ${a.tasks.total} tasks done today` : ''}. ${a.attr.blurb}`,
  }));
  const heroQuests = quests.map(q => ({ done: q.done, color: ATTR_BY_ID[q.attr].color }));

  const done = quests.filter(q => q.done).length;
  const addTask = () => {
    const e = st.addTask(newAttr ?? fa.id, newTask, newRepeat);
    setTaskErr(e);
    if (!e) setNewTask('');
  };
  const list = orderedQuests(quests);
  const tick = (q: (typeof quests)[number]) => {
    if (st.quickQuest(q.id)) return;
    if (q.id === 'thai') router.push('/thai'); else onGo(q.attr);
  };

  return (
    <Screen
      title={view === 'today' ? 'Today' : 'Status'}
      subtitle={life.name ? `${life.name} · day ${daysBetween(life.createdDay, today) + 1}` : `Day ${daysBetween(life.createdDay, today) + 1} · your life, levelled up`}
      right={
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={s.gear} activeOpacity={0.7}>
          <Text style={s.gearText}>⚙︎</Text>
        </TouchableOpacity>
      }
    >
      <View style={s.seg} accessibilityRole="tablist">
        {(['today', 'status'] as const).map(v => (
          <TouchableOpacity key={v} accessibilityRole="tab" accessibilityLabel={v === 'today' ? 'Today checklist' : 'Status ring'} accessibilityState={{ selected: view === v }} aria-selected={view === v}
            onPress={() => setView(v)} activeOpacity={0.8} style={[s.segBtn, view === v && s.segOn]}>
            <Text style={[s.segText, view === v && { color: Colors.onBrand }]}>{v === 'today' ? '✓  TODAY' : '◎  STATUS'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {view === 'today' && (
        <>
          <Card>
            <View style={s.levelRow}>
              <View style={{ flex: 1, gap: 5 }}>
                <View style={s.rowBetween}>
                  <Text style={s.progressBig}>{done}/{quests.length} done</Text>
                  <Text style={s.small}>LV {level} · {totalXp.toLocaleString()} XP</Text>
                </View>
                <Bar pct={quests.length ? done / quests.length : 0} color={Colors.ember} height={12} />
              </View>
              <View style={s.streak} accessibilityLabel={`${streak} day streak`}><Text style={s.streakText}>🔥 {streak}</Text></View>
            </View>
          </Card>

          {notices.length > 0 && (
            <Card color={Colors.wrongBg} style={{ borderColor: Colors.wrong, gap: 0, paddingVertical: 4 }}>
              {notices.map((n, i) => (
                <TouchableOpacity key={n.id} accessibilityRole="button" accessibilityLabel={`${n.text}. Open`} onPress={() => router.push(`/dog?id=${n.owner}`)} activeOpacity={0.7} style={[s.notice, i > 0 && s.divider]}>
                  <Text style={s.noticeText}>{n.level === 'expired' ? '⛔' : '⚠️'}  {n.text}</Text>
                  <Text style={s.noticeGo}>›</Text>
                </TouchableOpacity>
              ))}
            </Card>
          )}

          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {list.length === 0 && <Text style={[s.small, { paddingVertical: 12 }]}>Nothing yet. Add a task below, or open an attribute to set things up.</Text>}
            {list.map((q, i) => {
              const a = ATTR_BY_ID[q.attr];
              return (
                <View key={q.id} style={[s.quest, i > 0 && s.divider]}>
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${q.title}. ${q.done ? 'Done' : 'Not done'}${q.taskId ? '' : `. ${q.progress}`}`}
                    accessibilityState={{ checked: q.done }}
                    aria-checked={q.done}
                    onPress={() => tick(q)}
                    activeOpacity={0.7}
                    style={s.questHit}
                  >
                    <View style={[s.check, q.done && { backgroundColor: a.color, borderColor: Colors.borderStrong }]}>
                      {q.done && <Text style={s.checkMark}>✓</Text>}
                    </View>
                    <Text style={[s.questTitle, q.done && s.questDone]} numberOfLines={2}>{q.title}</Text>
                    {!q.taskId && <Text style={s.questProgress}>{q.progress}</Text>}
                    <Text style={[s.dot, { color: a.color }]} accessibilityLabel={a.label}>{a.emoji}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${a.label}`} onPress={() => onGo(q.attr)} activeOpacity={0.7} style={s.openBtn}>
                    <Text style={s.noticeGo}>›</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </Card>
          <Text style={[s.small, { textAlign: 'center' }]}>One tap ticks it (sleep, exercises, walks and meals use your usual amounts). Tap › to open the details. A day counts for your streak at half done.</Text>
        </>
      )}

      {view === 'status' && (<>
      <View style={[s.hero, Platform.OS === 'web' ? { boxShadow: `0 3px 0 0 ${Colors.borderStrong}` } as any : {}]}>
        <Hero3D
          width={heroW - 4}
          height={heroH}
          nodes={nodes}
          quests={heroQuests}
          portrait={life.portrait}
          level={level}
          levelPct={levelPct}
          score={score}
          selectedId={fa.id}
          onSelect={id => setPicked(id as AttrId)}
          onOpen={id => onGo(id as AttrId)}
          onPortrait={changePhoto}
        />
      </View>
      <ErrorText>{photoErr}</ErrorText>

      <Card style={{ borderColor: fa.dark }}>
        <View style={s.focusRow}>
          <View style={[s.focusScore, { backgroundColor: fa.color }]}>
            <Text style={s.focusScoreText}>{focus.score ?? '–'}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.focusName, { color: fa.dark }]}>{fa.emoji}  {fa.label.toUpperCase()} · LV {focus.level}</Text>
            <Text style={s.focusHint}>{fa.blurb}</Text>
            {focus.decay > 0 && <Text style={[s.small, { color: Colors.wrong, fontWeight: '700' }]}>⚠ −{focus.decay} XP lost to {focus.missed} missed day{focus.missed === 1 ? '' : 's'}</Text>}
            {focus.trend !== null && (
              <Text style={[s.small, { fontWeight: '700', color: focus.trend > 0 ? Colors.jade : focus.trend < 0 ? Colors.wrong : Colors.textDim }]}>
                {focus.trend > 0 ? `▲ up ${focus.trend}` : focus.trend < 0 ? `▼ down ${-focus.trend}` : '= unchanged'} on the 7 days before
              </Text>
            )}
          </View>
        </View>
        <Text style={s.small}>
          {focus.tasks.total ? `${focus.tasks.done}/${focus.tasks.total} tasks done today` : 'No tasks yet — add one below.'}
          {openTask ? ` · Next: ${openTask.title}` : ''}
        </Text>
        {!picked && scored.length > 0 && <Text style={s.small}>Your weakest attribute right now — tap another label to look at it.</Text>}
        <Btn small label={`OPEN ${fa.label.toUpperCase()} ›`} color={fa.color} onPress={() => onGo(fa.id)} />
      </Card>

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

      </>)}

      {view === 'today' && (
      <View>
        <SectionTitle>ADD A TASK</SectionTitle>
        <Card style={{ marginTop: 8 }}>
          <View style={s.chips}>
            {ATTRS.map(a => <Chip key={a.id} label={`${a.emoji} ${a.label}`} active={(newAttr ?? fa.id) === a.id} color={a.color} onPress={() => setNewAttr(a.id)} />)}
          </View>
          <View style={[s.rowEnd]}>
            <Field label="NEW TASK" value={newTask} onChangeText={t => { setNewTask(t); setTaskErr(null); }} maxLength={80} placeholder="e.g. 20 min of drawing" onSubmit={addTask} />
            <Btn small label="ADD" accessibilityLabel="Add task" color={ATTR_BY_ID[newAttr ?? fa.id].color} onPress={addTask} />
          </View>
          <RepeatTick value={newRepeat} onChange={setNewRepeat} color={ATTR_BY_ID[newAttr ?? fa.id].color} />
          <ErrorText>{taskErr}</ErrorText>
        </Card>
      </View>
      )}

      {view === 'status' && (
      <View>
        <SectionTitle right={<Text style={s.small}>vs the 7 days before</Text>}>PERFORMANCE</SectionTitle>
        <Card style={{ marginTop: 8, gap: 0, paddingVertical: 6 }}>
          {attrs.map((x, i) => {
            const tr = x.trend;
            return (
              <TouchableOpacity
                key={x.attr.id}
                accessibilityRole="button"
                accessibilityLabel={`${x.attr.label}: ${x.score === null ? 'no score yet' : `score ${x.score}`}, level ${x.level}${tr === null ? '' : tr === 0 ? ', unchanged on the week before' : `, ${tr > 0 ? 'up' : 'down'} ${Math.abs(tr)} on the week before`}. Focus it`}
                onPress={() => setPicked(x.attr.id)}
                activeOpacity={0.7}
                style={[s.perf, i > 0 && s.divider]}
              >
                <Text style={[s.perfName, { color: x.attr.dark }]}>{x.attr.short}</Text>
                <Text style={s.perfLv}>LV {x.level}</Text>
                <View style={{ flex: 1 }}><Bar pct={(x.score ?? 0) / 100} color={x.score === null ? Colors.border : x.attr.color} height={8} /></View>
                <Text style={s.perfScore}>{x.score ?? '–'}</Text>
                <Text style={[s.perfTrend, tr !== null && tr > 0 && { color: Colors.jade }, tr !== null && tr < 0 && { color: Colors.wrong }]}>
                  {tr === null ? '' : tr > 0 ? `▲${tr}` : tr < 0 ? `▼${-tr}` : '='}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Card>
      </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  gear: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  gearText: { fontSize: 22, color: Colors.text },
  hero: { alignSelf: 'center', borderRadius: 18, borderWidth: 2, borderColor: Colors.borderStrong, overflow: 'hidden', backgroundColor: '#f3f2ee', marginBottom: 3 },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  focusScore: { width: 54, height: 54, borderRadius: 14, borderWidth: 2, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  focusScoreText: { color: Colors.onBrand, fontSize: 22, fontFamily: Fonts.hud },
  focusName: { fontSize: 12, fontFamily: Fonts.hud, letterSpacing: 1 },
  focusHint: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lvBadge: { backgroundColor: Colors.ember, borderRadius: 10, borderWidth: 2, borderColor: Colors.borderStrong, paddingHorizontal: 10, paddingVertical: 8 },
  lvText: { color: Colors.onBrand, fontSize: 14, fontFamily: Fonts.hud },
  streak: { backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 2, borderColor: Colors.border, paddingHorizontal: 10, paddingVertical: 8 },
  streakText: { color: Colors.text, fontSize: 14, fontFamily: Fonts.hud },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  rowEnd: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  small: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
  notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 8 },
  noticeText: { flex: 1, color: Colors.text, fontSize: 13, fontFamily: Fonts.body, fontWeight: '700' },
  noticeGo: { color: Colors.textDim, fontSize: 22 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 2 },
  groupName: { fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  quest: { flexDirection: 'row', alignItems: 'center' },
  questHit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8 },
  openBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { fontSize: 16 },
  progressBig: { color: Colors.text, fontSize: 18, fontFamily: Fonts.hud },
  seg: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: Colors.ember, borderColor: Colors.borderStrong },
  segText: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.hud, letterSpacing: 1 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: Colors.onBrand, fontSize: 14, fontWeight: '800' },
  questTitle: { flex: 1, color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' },
  questDone: { color: Colors.textMuted, textDecorationLine: 'line-through' },
  questProgress: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.hud },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  perf: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  perfName: { width: 34, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1 },
  perfLv: { width: 38, color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud },
  perfScore: { width: 28, textAlign: 'right', color: Colors.text, fontSize: 13, fontFamily: Fonts.hud },
  perfTrend: { width: 38, color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.hud },
});
