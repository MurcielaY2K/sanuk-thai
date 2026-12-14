import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { router } from 'expo-router';
import { Card, SectionTitle, Btn, Chip, Field, Empty, ErrorText, Bar, parseNum } from '../life/ui';
import type { Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore, dogImageKey } from '../../store/lifeStore';
import { useStoredImage } from '../../lib/useImage';
import {
  DOG_LOG_META, DogLogKind, Dog, Reminder, addDays, dueLabel, daysBetween, isValidDay,
} from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

const EMOJIS = ['🐕', '🐶', '🦮', '🐩', '🐕‍🦺', '🐺'];
const PRESETS = ['Vaccine', 'Rabies booster', 'Flea & tick', 'Deworming', 'Vet check-up', 'Grooming'];
const QUICK: DogLogKind[] = ['walk', 'feed', 'meds', 'groom', 'vet'];
const REPEATS: [number | null, string][] = [[null, 'Once'], [30, '30 days'], [90, '3 months'], [180, '6 months'], [365, 'Yearly']];

function DogAvatar({ dog }: { dog: Dog }) {
  const uri = useStoredImage(dogImageKey(dog.id), dog.hasPhoto);
  return (
    <View style={s.avatar}>
      {uri ? <Image source={{ uri }} style={{ width: 52, height: 52 }} resizeMode="cover" accessibilityLabel={`Photo of ${dog.name}`} /> : <Text style={{ fontSize: 30 }}>{dog.emoji}</Text>}
    </View>
  );
}

function ageText(birthday: string | null, today: string): string {
  if (!birthday) return '';
  const days = daysBetween(birthday, today);
  if (days < 0) return '';
  const y = Math.floor(days / 365.25);
  const m = Math.floor((days - y * 365.25) / 30.44);
  return y >= 1 ? `${y}y ${m}m` : `${Math.max(0, m)}m`;
}

type DogValues = { name: string; breed: string; birthday: string | null; emoji: string; notes: string };

// One form for adding a dog and for editing one.
function DogForm({ initial, onSave, onCancel, accent }: {
  initial?: Dog; onSave: (v: DogValues) => string | null; onCancel?: () => void; accent: Accent;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [breed, setBreed] = useState(initial?.breed ?? '');
  const [birth, setBirth] = useState(initial?.birthday ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '🐕');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [err, setErr] = useState<string | null>(null);
  const submit = () => {
    const e = onSave({ name, breed, birthday: birth.trim() ? birth.trim() : null, emoji, notes });
    setErr(e);
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={s.chips}>{EMOJIS.map(e => <Chip key={e} label={e} active={emoji === e} color={accent.color} onPress={() => setEmoji(e)} />)}</View>
      <View style={s.twoCol}>
        <Field label="NAME" value={name} onChangeText={setName} maxLength={30} />
        <Field label="BREED" value={breed} onChangeText={setBreed} maxLength={40} placeholder="optional" />
      </View>
      <Field label="BIRTHDAY (YYYY-MM-DD)" value={birth} onChangeText={setBirth} placeholder="optional, e.g. 2021-04-17" maxLength={10} />
      <Field label="NOTES" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="allergies, vet name, microchip…" />
      <ErrorText>{err}</ErrorText>
      <Btn label={initial ? 'SAVE CHANGES' : 'SAVE DOG'} color={accent.color} onPress={submit} />
      {onCancel && <Btn ghost label="CANCEL" onPress={onCancel} />}
    </View>
  );
}

export default function DogsModule({ accent }: { accent: Accent }) {
  const { life, today } = useLife();
  const st = useLifeStore.getState();
  const t = life.targets;
  const dogs = life.dogs;
  const dogName = (id: string) => dogs.find(d => d.id === id)?.name ?? '?';

  // who a quick-log applies to (everyone unless switched off), and on which day
  const [off, setOff] = useState<string[]>([]);
  const active = dogs.filter(d => !off.includes(d.id));
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const logDay = when === 'today' ? today : addDays(today, -1);
  const [flash, setFlash] = useState<string | null>(null);
  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(null), 1800); };
  const quick = (kind: DogLogKind) => {
    if (!active.length) return say('Pick at least one dog');
    st.logDog(active.map(d => d.id), kind, undefined, logDay);
    say(`✓ ${DOG_LOG_META[kind].label} · ${active.map(d => d.name).join(', ')}${when === 'yesterday' ? ' (yesterday)' : ''}`);
  };

  // weigh
  const [kg, setKg] = useState('');
  const [kgErr, setKgErr] = useState<string | null>(null);
  const weigh = () => {
    const n = parseNum(kg);
    if (active.length !== 1) return setKgErr('Select exactly one dog to log a weight.');
    if (n === null || Number.isNaN(n) || n <= 0 || n > 120) return setKgErr('Enter a weight in kg (0–120).');
    setKgErr(null); setKg('');
    st.logDog([active[0].id], 'weigh', { value: Math.round(n * 10) / 10 }, logDay);
    say(`✓ ${active[0].name} · ${n} kg`);
  };

  // add / edit dogs
  const [adding, setAdding] = useState(false);
  const [confirmDog, setConfirmDog] = useState<string | null>(null);

  // reminders (add + edit share the same fields)
  const [rDog, setRDog] = useState<string | null>(null);
  const [rTitle, setRTitle] = useState('');
  const [rDue, setRDue] = useState(addDays(today, 30));
  const [rEvery, setREvery] = useState<number | null>(null);
  const [rErr, setRErr] = useState<string | null>(null);
  const dogForReminder = rDog && dogs.some(d => d.id === rDog) ? rDog : dogs[0]?.id ?? null;
  const addReminder = () => {
    if (!dogForReminder) return setRErr('Add a dog first.');
    const e = st.addReminder({ dogId: dogForReminder, title: rTitle, due: rDue.trim(), everyDays: rEvery });
    if (e) return setRErr(e);
    setRErr(null); setRTitle('');
  };
  const reminders = [...life.reminders].sort((a, b) => (a.due < b.due ? -1 : 1));
  const [editRem, setEditRem] = useState<string | null>(null);
  const [erTitle, setErTitle] = useState('');
  const [erDue, setErDue] = useState('');
  const [erEvery, setErEvery] = useState<number | null>(null);
  const [erErr, setErErr] = useState<string | null>(null);
  const startEditRem = (r: Reminder) => { setEditRem(r.id); setErTitle(r.title); setErDue(r.due); setErEvery(r.everyDays); setErErr(null); };
  const saveEditRem = (id: string) => {
    const e = st.updateReminder(id, { title: erTitle, due: erDue.trim(), everyDays: erEvery });
    if (e) return setErErr(e);
    setEditRem(null);
  };
  const [confirmLog, setConfirmLog] = useState<string | null>(null);

  // targets
  const [tWalks, setTWalks] = useState(String(t.dogWalksPerDay));
  const [tMeals, setTMeals] = useState(String(t.dogMealsPerDay));
  const [tErr, setTErr] = useState<string | null>(null);
  const [tSaved, setTSaved] = useState(false);
  const saveTargets = () => {
    const w = parseNum(tWalks), m = parseNum(tMeals);
    if (w === null || Number.isNaN(w) || w < 1 || w > 10 || m === null || Number.isNaN(m) || m < 1 || m > 10) return setTErr('Use 1–10 for both.');
    setTErr(null); st.setTargets({ dogWalksPerDay: Math.round(w), dogMealsPerDay: Math.round(m) });
    setTSaved(true); setTimeout(() => setTSaved(false), 1500);
  };

  const recent = [...life.dogLogs].sort((a, b) => b.ts - a.ts).slice(0, 12);
  const showForm = adding || dogs.length === 0;

  return (
    <View style={{ gap: 12 }}>
      {showForm && (
        <Card>
          <SectionTitle>{dogs.length ? 'ADD ANOTHER DOG' : 'ADD YOUR FIRST DOG'}</SectionTitle>
          <DogForm
            accent={accent}
            key={dogs.length}
            onSave={v => { const e = st.addDog(v); if (!e) setAdding(false); return e; }}
            onCancel={dogs.length ? () => setAdding(false) : undefined}
          />
        </Card>
      )}

      {dogs.length > 0 && (
        <>
          <Card>
            <SectionTitle right={flash ? <Text style={s.ok}>{flash}</Text> : undefined}>LOG FOR</SectionTitle>
            <View style={s.chips}>
              {dogs.map(d => (
                <Chip key={d.id} label={`${d.emoji} ${d.name}`} color={accent.color} active={!off.includes(d.id)}
                  onPress={() => setOff(o => (o.includes(d.id) ? o.filter(x => x !== d.id) : [...o, d.id]))} />
              ))}
            </View>
            <View style={s.chips}>
              <Chip label="Today" active={when === 'today'} color={accent.color} onPress={() => setWhen('today')} />
              <Chip label="Yesterday" active={when === 'yesterday'} color={accent.color} onPress={() => setWhen('yesterday')} />
            </View>
            <View style={s.quickGrid}>
              {QUICK.map(k => (
                <TouchableOpacity key={k} accessibilityRole="button" accessibilityLabel={`Log ${DOG_LOG_META[k].label}`} onPress={() => quick(k)} activeOpacity={0.8} style={[s.quickBtn, { backgroundColor: accent.color + '22' }]}>
                  <Text style={{ fontSize: 26 }}>{DOG_LOG_META[k].emoji}</Text>
                  <Text style={s.quickLabel}>{DOG_LOG_META[k].label.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={s.twoCol}>
              <Field label="WEIGH (ONE DOG)" value={kg} onChangeText={setKg} numeric suffix="kg" placeholder="0.0" onSubmit={weigh} />
              <View style={{ paddingTop: 18 }}><Btn small label="SAVE" color={accent.color} onPress={weigh} /></View>
            </View>
            <ErrorText>{kgErr}</ErrorText>
          </Card>

          <View style={{ gap: 12 }}>
            <SectionTitle right={!showForm ? <Btn small ghost label="+ DOG" onPress={() => setAdding(true)} /> : undefined}>TODAY</SectionTitle>
            {dogs.map(d => {
              const logs = life.dogLogs.filter(l => l.dogId === d.id);
              const walks = logs.filter(l => l.day === today && l.kind === 'walk').length;
              const meals = logs.filter(l => l.day === today && l.kind === 'feed').length;
              const weight = [...logs].filter(l => l.kind === 'weigh').sort((a, b) => b.ts - a.ts)[0];
              const age = ageText(d.birthday, today);
              return (
                <Card key={d.id}>
                  <View style={s.dogHead}>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${d.name}'s page`} onPress={() => router.push(`/dog?id=${d.id}`)} activeOpacity={0.8}>
                      <DogAvatar dog={d} />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <Text style={s.dogName}>{d.name}</Text>
                      <Text style={s.dim}>{[d.breed, age, weight ? `${weight.value} kg` : ''].filter(Boolean).join(' · ') || 'no details yet'}</Text>
                    </View>
                    <Btn small label="DETAILS ›" accessibilityLabel={`Details and records for ${d.name}`} color={accent.color} onPress={() => router.push(`/dog?id=${d.id}`)} />
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={confirmDog === d.id ? `Confirm remove ${d.name}` : `Remove ${d.name}`}
                      onPress={() => { if (confirmDog === d.id) { st.deleteDog(d.id); setConfirmDog(null); } else setConfirmDog(d.id); }} style={s.del} activeOpacity={0.7}>
                      <Text style={[s.delText, confirmDog === d.id && { color: Colors.wrong }]}>{confirmDog === d.id ? 'Remove + logs?' : '✕'}</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={s.twoCol}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.k}>🦮 WALKS {walks}/{t.dogWalksPerDay}</Text>
                      <Bar pct={walks / t.dogWalksPerDay} color={accent.color} height={10} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.k}>🍖 MEALS {meals}/{t.dogMealsPerDay}</Text>
                      <Bar pct={meals / t.dogMealsPerDay} color={Colors.ember} height={10} />
                    </View>
                  </View>
                  {!!d.notes && <Text style={s.dim}>{d.notes}</Text>}
                </Card>
              );
            })}
          </View>

          <Card>
            <SectionTitle>🩺 REMINDERS</SectionTitle>
            {reminders.length === 0 ? <Empty>No reminders. Add vaccines, meds, flea & tick…</Empty> : reminders.map((r, i) => {
              const late = r.due < today;
              if (editRem === r.id) {
                return (
                  <View key={r.id} style={[s.addBox, i > 0 && s.divider, { borderTopWidth: i > 0 ? 1 : 0 }]}>
                    <Text style={s.k}>EDIT REMINDER · {dogName(r.dogId).toUpperCase()}</Text>
                    <Field label="TITLE" value={erTitle} onChangeText={setErTitle} maxLength={60} />
                    <Field label="DUE (YYYY-MM-DD)" value={erDue} onChangeText={setErDue} maxLength={10} />
                    <View style={s.chips}>{REPEATS.map(([n, l]) => <Chip key={l} label={l} active={erEvery === n} color={accent.color} onPress={() => setErEvery(n)} />)}</View>
                    <ErrorText>{erErr}</ErrorText>
                    <View style={s.chips}>
                      <Btn small label="SAVE CHANGES" color={accent.color} onPress={() => saveEditRem(r.id)} />
                      <Btn small ghost label="CANCEL" onPress={() => setEditRem(null)} />
                    </View>
                  </View>
                );
              }
              return (
                <View key={r.id} style={[s.rem, i > 0 && s.divider]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.strong}>{r.title} · {dogName(r.dogId)}</Text>
                    <Text style={[s.dim, late && { color: Colors.wrong, fontWeight: '700' }]}>{dueLabel(r.due, today)} · {r.due}{r.everyDays ? ` · every ${r.everyDays}d` : ''}</Text>
                  </View>
                  <Btn small label={r.everyDays ? 'DONE ↻' : 'DONE'} accessibilityLabel={`Mark ${r.title} done`} color={accent.color} onPress={() => st.completeReminder(r.id)} />
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Edit reminder ${r.title}`} onPress={() => startEditRem(r)} style={s.del} activeOpacity={0.7}>
                    <Text style={s.delText}>✎</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete reminder ${r.title}`} onPress={() => st.deleteReminder(r.id)} style={s.del} activeOpacity={0.7}>
                    <Text style={s.delText}>✕</Text>
                  </TouchableOpacity>
                </View>
              );
            })}

            <View style={s.addBox}>
              <Text style={s.k}>NEW REMINDER</Text>
              {dogs.length > 1 && <View style={s.chips}>{dogs.map(d => <Chip key={d.id} label={d.name} active={dogForReminder === d.id} color={accent.color} onPress={() => setRDog(d.id)} />)}</View>}
              <View style={s.chips}>{PRESETS.map(p => <Chip key={p} label={p} active={rTitle === p} color={accent.color} onPress={() => setRTitle(p)} />)}</View>
              <Field label="TITLE" value={rTitle} onChangeText={setRTitle} maxLength={60} placeholder="or type your own" />
              <Field label="DUE (YYYY-MM-DD)" value={rDue} onChangeText={setRDue} maxLength={10} />
              <View style={s.chips}>
                {[['+7d', 7], ['+30d', 30], ['+3m', 90], ['+1y', 365]].map(([l, n]) => <Chip key={l as string} label={l as string} active={false} onPress={() => setRDue(addDays(today, n as number))} />)}
              </View>
              <Text style={s.k}>REPEATS</Text>
              <View style={s.chips}>{REPEATS.map(([n, l]) => <Chip key={l} label={l} active={rEvery === n} color={accent.color} onPress={() => setREvery(n)} />)}</View>
              <ErrorText>{rErr}</ErrorText>
              <Btn label="ADD REMINDER" color={accent.color} onPress={addReminder} />
              {!isValidDay(rDue.trim()) && <Text style={s.dim}>Date format: 2026-12-31</Text>}
            </View>
          </Card>

          <Card>
            <SectionTitle>RECENT</SectionTitle>
            {recent.length === 0 ? <Empty>Nothing logged yet.</Empty> : recent.map((l, i) => (
              <View key={l.id} style={[s.rem, i > 0 && s.divider]}>
                <Text style={{ fontSize: 20 }}>{DOG_LOG_META[l.kind].emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.strong}>{DOG_LOG_META[l.kind].label} · {dogName(l.dogId)}{l.value ? ` · ${l.value} kg` : ''}</Text>
                  <Text style={s.dim}>{l.day} · {new Date(l.ts).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}</Text>
                </View>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={confirmLog === l.id ? 'Confirm delete log' : 'Delete log'}
                  onPress={() => { if (confirmLog === l.id) { st.deleteDogLog(l.id); setConfirmLog(null); } else setConfirmLog(l.id); }} style={s.del} activeOpacity={0.7}>
                  <Text style={[s.delText, confirmLog === l.id && { color: Colors.wrong }]}>{confirmLog === l.id ? 'Delete?' : '✕'}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </Card>

          <Card>
            <SectionTitle>🎯 TARGETS (PER DOG)</SectionTitle>
            <View style={s.twoCol}>
              <Field label="WALKS / DAY" value={tWalks} onChangeText={setTWalks} numeric />
              <Field label="MEALS / DAY" value={tMeals} onChangeText={setTMeals} numeric />
            </View>
            <ErrorText>{tErr}</ErrorText>
            <Btn label={tSaved ? '✓ SAVED' : 'SAVE TARGETS'} color={accent.color} onPress={saveTargets} />
          </Card>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  twoCol: { flexDirection: 'row', gap: 10 },
  ok: { color: Colors.jade, fontSize: 11, fontFamily: Fonts.hud, maxWidth: 200 },
  k: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  strong: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  quickGrid: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong },
  quickLabel: { color: Colors.text, fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1 },
  dogHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.bgInset, alignItems: 'center', justifyContent: 'center' },
  dogName: { color: Colors.text, fontSize: 20, fontFamily: Fonts.display, fontWeight: '700' },
  rem: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
  addBox: { gap: 10, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12, marginTop: 4 },
  del: { minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center' },
  delText: { color: Colors.textMuted, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
});
