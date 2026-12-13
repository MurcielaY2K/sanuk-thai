import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Card, SectionTitle, Btn, Chip, Field, Empty, ErrorText, parseNum } from '../components/life/ui';
import DocManager, { DOG_KINDS } from '../components/life/DocManager';
import { useLife } from '../lib/useLife';
import { useLifeStore, dogImageKey } from '../store/lifeStore';
import { useStoredImage } from '../lib/useImage';
import { pickDogPhoto } from '../lib/photo';
import { DOMAIN_META, DOG_LOG_META, daysBetween, dueLabel, isValidDay, fmt1 } from '../lib/life';
import { Colors } from '../constants/colors';
import { Fonts } from '../constants/typography';

const M = DOMAIN_META.dogs;
const EMOJIS = ['🐕', '🐶', '🦮', '🐩', '🐕‍🦺', '🐺'];

function ageText(birthday: string | null, today: string): string {
  if (!birthday) return '';
  const days = daysBetween(birthday, today);
  if (days < 0) return '';
  const y = Math.floor(days / 365.25);
  const m = Math.floor((days - y * 365.25) / 30.44);
  if (y >= 1) return `${y} year${y === 1 ? '' : 's'}${m ? ` ${m} month${m === 1 ? '' : 's'}` : ''}`;
  return `${m} month${m === 1 ? '' : 's'}`;
}

export default function DogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { life, today } = useLife();
  const dog = life.dogs.find(d => d.id === id);
  const st = useLifeStore.getState();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const photo = useStoredImage(dog ? dogImageKey(dog.id) : null, !!dog?.hasPhoto);

  // profile draft — re-seeded whenever you open a different dog
  const [f, setF] = useState({ name: '', breed: '', sex: '' as '' | 'm' | 'f', birthday: '', color: '', microchip: '', neutered: null as boolean | null, vet: '', vetPhone: '', notes: '', emoji: '🐕' });
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  useEffect(() => {
    if (!dog) return;
    setF({ name: dog.name, breed: dog.breed, sex: dog.sex, birthday: dog.birthday ?? '', color: dog.color, microchip: dog.microchip, neutered: dog.neutered, vet: dog.vet, vetPhone: dog.vetPhone, notes: dog.notes, emoji: dog.emoji });
    setErr(null); setSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dog?.id]);

  // weight
  const [kg, setKg] = useState('');
  const [kgDay, setKgDay] = useState(today);
  const [kgErr, setKgErr] = useState<string | null>(null);
  const [confirmLog, setConfirmLog] = useState<string | null>(null);

  if (!dog) {
    return (
      <Screen title="Dog" right={<Btn small ghost label="‹ BACK" onPress={back} />}>
        <Empty>This dog isn’t here any more.</Empty>
      </Screen>
    );
  }

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF(p => ({ ...p, [k]: v })); setSaved(false); };
  const saveProfile = () => {
    const e = st.updateDog(dog.id, {
      name: f.name, breed: f.breed, sex: f.sex, birthday: f.birthday.trim() || null, color: f.color, microchip: f.microchip,
      neutered: f.neutered, vet: f.vet, vetPhone: f.vetPhone, notes: f.notes, emoji: f.emoji,
    });
    setErr(e); setSaved(!e);
    if (!e) setTimeout(() => setSaved(false), 1800);
  };
  const changePhoto = async () => {
    setPhotoErr(null);
    try {
      const d = await pickDogPhoto();
      if (d) { const e = await st.setDogPhoto(dog.id, d); if (e) setPhotoErr(e); }
    } catch (e: any) { setPhotoErr(e?.message ?? 'Could not use that picture.'); }
  };

  const weights = life.dogLogs.filter(l => l.dogId === dog.id && l.kind === 'weigh' && l.value !== undefined)
    .sort((a, b) => (a.day === b.day ? a.ts - b.ts : a.day < b.day ? -1 : 1));
  const latest = weights[weights.length - 1];
  const addWeight = () => {
    const n = parseNum(kg);
    if (n === null || Number.isNaN(n) || n <= 0 || n > 120) return setKgErr('Enter a weight in kg (0–120).');
    if (!isValidDay(kgDay.trim())) return setKgErr('Date must look like 2026-12-31.');
    setKgErr(null); setKg(''); setKgDay(today);
    st.logDog([dog.id], 'weigh', { value: Math.round(n * 10) / 10 }, kgDay.trim());
  };
  const wMin = Math.min(...weights.map(w => w.value!)), wMax = Math.max(...weights.map(w => w.value!));
  const recentW = weights.slice(-10);

  const myReminders = life.reminders.filter(r => r.dogId === dog.id).sort((a, b) => (a.due < b.due ? -1 : 1));
  const age = ageText(dog.birthday, today);
  const summary = [dog.breed, dog.sex === 'm' ? 'male' : dog.sex === 'f' ? 'female' : '', age, latest ? `${fmt1(latest.value!)} kg` : ''].filter(Boolean).join(' · ');

  return (
    <Screen title={dog.name} emoji={dog.emoji} color={M.dark} subtitle={summary || 'Add details below'} right={<Btn small ghost label="‹ BACK" onPress={back} />}>
      {/* PHOTO */}
      <Card>
        <View style={s.photoRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={dog.hasPhoto ? `Change ${dog.name}'s photo` : `Add a photo of ${dog.name}`} onPress={changePhoto} activeOpacity={0.85} style={s.photo}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 96, height: 96 }} resizeMode="cover" accessibilityLabel={`Photo of ${dog.name}`} /> : <Text style={{ fontSize: 44 }}>{dog.emoji}</Text>}
          </TouchableOpacity>
          <View style={{ flex: 1, gap: 8 }}>
            <Btn small label={dog.hasPhoto ? 'CHANGE PHOTO' : 'ADD PHOTO'} onPress={changePhoto} color={M.color} />
            {dog.hasPhoto && <Btn small ghost label="REMOVE PHOTO" onPress={() => st.setDogPhoto(dog.id, null)} />}
          </View>
        </View>
        <ErrorText>{photoErr}</ErrorText>
      </Card>

      {/* PROFILE */}
      <Card>
        <SectionTitle right={saved ? <Text style={s.ok}>✓ saved</Text> : undefined}>PROFILE</SectionTitle>
        <View style={s.chips}>{EMOJIS.map(e => <Chip key={e} label={e} active={f.emoji === e} color={M.color} onPress={() => set('emoji', e)} />)}</View>
        <View style={s.two}>
          <Field label="NAME" value={f.name} onChangeText={v => set('name', v)} maxLength={30} />
          <Field label="BREED" value={f.breed} onChangeText={v => set('breed', v)} maxLength={40} />
        </View>
        <Text style={s.k}>SEX</Text>
        <View style={s.chips}>
          {([['m', 'Male'], ['f', 'Female'], ['', 'Not set']] as ['m' | 'f' | '', string][]).map(([v, l]) => <Chip key={l} label={l} active={f.sex === v} color={M.color} onPress={() => set('sex', v)} />)}
        </View>
        <View style={s.two}>
          <Field label="BIRTHDAY (YYYY-MM-DD)" value={f.birthday} onChangeText={v => set('birthday', v)} maxLength={10} placeholder="e.g. 2021-04-17" />
          <Field label="COLOUR / MARKINGS" value={f.color} onChangeText={v => set('color', v)} maxLength={40} />
        </View>
        {!!f.birthday && isValidDay(f.birthday.trim()) && <Text style={s.dim}>Age: {ageText(f.birthday.trim(), today) || 'not born yet?'}</Text>}
        <Text style={s.k}>NEUTERED / SPAYED</Text>
        <View style={s.chips}>
          {([[true, 'Yes'], [false, 'No'], [null, 'Not set']] as [boolean | null, string][]).map(([v, l]) => <Chip key={l} label={l} active={f.neutered === v} color={M.color} onPress={() => set('neutered', v)} />)}
        </View>
        <Field label="MICROCHIP NUMBER" value={f.microchip} onChangeText={v => set('microchip', v)} maxLength={30} />
        <View style={s.two}>
          <Field label="VET / CLINIC" value={f.vet} onChangeText={v => set('vet', v)} maxLength={60} />
          <Field label="VET PHONE" value={f.vetPhone} onChangeText={v => set('vetPhone', v)} maxLength={30} />
        </View>
        <Field label="ALLERGIES & NOTES" value={f.notes} onChangeText={v => set('notes', v)} multiline maxLength={600} />
        <ErrorText>{err}</ErrorText>
        <Btn label="SAVE PROFILE" color={M.color} onPress={saveProfile} />
      </Card>

      {/* WEIGHT */}
      <Card>
        <SectionTitle>⚖️ WEIGHT</SectionTitle>
        {latest ? <Text style={s.big}>{fmt1(latest.value!)} <Text style={s.dim}>kg · {latest.day}</Text></Text> : <Empty>No weigh-ins yet.</Empty>}
        {recentW.length > 1 && (
          <View style={s.spark} accessibilityRole="image" accessibilityLabel={`Weight history: ${recentW.map(w => `${fmt1(w.value!)} kg`).join(', ')}`}>
            {recentW.map(w => (
              <View key={w.id} style={[s.sparkBar, { height: 10 + (wMax === wMin ? 0.5 : (w.value! - wMin) / (wMax - wMin)) * 38 }]} />
            ))}
          </View>
        )}
        <View style={s.two}>
          <Field label="WEIGHT (KG)" value={kg} onChangeText={setKg} numeric suffix="kg" onSubmit={addWeight} />
          <Field label="DATE" value={kgDay} onChangeText={setKgDay} maxLength={10} />
        </View>
        <ErrorText>{kgErr}</ErrorText>
        <Btn small label="ADD WEIGHT" color={M.color} onPress={addWeight} />
        {[...weights].reverse().slice(0, 8).map((w, i, arr) => {
          const prev = arr[i + 1];
          const diff = prev ? w.value! - prev.value! : null;
          return (
            <View key={w.id} style={s.hist}>
              <Text style={s.dim}>{w.day}</Text>
              <Text style={s.strong}>{fmt1(w.value!)} kg</Text>
              <Text style={s.dim}>{diff === null ? '' : `${diff > 0 ? '+' : ''}${fmt1(diff)}`}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={confirmLog === w.id ? 'Confirm delete weigh-in' : 'Delete weigh-in'}
                onPress={() => { if (confirmLog === w.id) { st.deleteDogLog(w.id); setConfirmLog(null); } else setConfirmLog(w.id); }} style={s.del} activeOpacity={0.7}>
                <Text style={[s.delText, confirmLog === w.id && { color: Colors.wrong }]}>{confirmLog === w.id ? 'Delete?' : '✕'}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </Card>

      {/* VACCINES & RECORDS */}
      <View style={{ gap: 10 }}>
        <SectionTitle>💉 VACCINATIONS & RECORDS</SectionTitle>
        <DocManager owner={dog.id} kinds={DOG_KINDS} emptyText="No records yet. Add a vaccine with its date and a picture of the vaccination book or certificate." />
      </View>

      {/* REMINDERS */}
      <Card>
        <SectionTitle>🩺 REMINDERS</SectionTitle>
        {myReminders.length === 0 ? <Empty>None. Adding a vaccine with a next-due date sets one for you.</Empty> : myReminders.map(r => (
          <View key={r.id} style={s.hist}>
            <View style={{ flex: 1 }}>
              <Text style={s.strong}>{r.title}</Text>
              <Text style={[s.dim, r.due < today && { color: Colors.wrong, fontWeight: '700' }]}>{dueLabel(r.due, today)} · {r.due}{r.everyDays ? ` · every ${r.everyDays}d` : ''}</Text>
            </View>
            <Btn small label={r.everyDays ? 'DONE ↻' : 'DONE'} accessibilityLabel={`Mark ${r.title} done`} color={M.color} onPress={() => st.completeReminder(r.id)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { width: 96, height: 96, borderRadius: 48, overflow: 'hidden', borderWidth: 3, borderColor: Colors.borderStrong, backgroundColor: Colors.bgInset, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  two: { flexDirection: 'row', gap: 10 },
  ok: { color: Colors.jade, fontSize: 11, fontFamily: Fonts.hud },
  k: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  strong: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  big: { color: Colors.text, fontSize: 30, fontFamily: Fonts.hud },
  spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 52 },
  sparkBar: { flex: 1, backgroundColor: M.color, borderRadius: 3 },
  hist: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.border },
  del: { minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center' },
  delText: { color: Colors.textMuted, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
});
