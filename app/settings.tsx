import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform, TextInput } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, SectionTitle, Btn, Field, ErrorText, parseNum } from '../components/life/ui';
import { useLifeStore } from '../store/lifeStore';
import { useProgressStore } from '../store/progressStore';
import { useSrsStore } from '../store/srsStore';
import { pickPortrait } from '../lib/photo';
import { exportBackup, restoreBackup, pickTextFile } from '../lib/backup';
import { StorageKeys } from '../constants/storageKeys';
import { clearImages } from '../lib/imageStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '../constants/colors';
import { Fonts } from '../constants/typography';

export default function SettingsScreen() {
  const name = useLifeStore(s => s.name);
  const portrait = useLifeStore(s => s.portrait);
  const [draftName, setDraftName] = useState(name);
  const [nameSaved, setNameSaved] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pasted, setPasted] = useState('');
  const targets = useLifeStore(s => s.targets);
  const [tXp, setTXp] = useState(String(targets.thaiXpPerDay));
  const [tWords, setTWords] = useState(String(targets.wordGoal));
  const [tErr, setTErr] = useState<string | null>(null);
  const [tSaved, setTSaved] = useState(false);
  const saveThai = () => {
    const xp = parseNum(tXp), w = parseNum(tWords);
    if (xp === null || Number.isNaN(xp) || xp < 5 || xp > 500) return setTErr('Daily XP should be 5–500.');
    if (w === null || Number.isNaN(w) || w < 10 || w > 5000) return setTErr('Word goal should be 10–5000.');
    setTErr(null);
    useLifeStore.getState().setTargets({ thaiXpPerDay: Math.round(xp), wordGoal: Math.round(w) });
    setTSaved(true); setTimeout(() => setTSaved(false), 1500);
  };
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const say = (ok: boolean, text: string) => setMsg({ ok, text });

  const changePhoto = async () => {
    try {
      const d = await pickPortrait();
      if (d) { useLifeStore.getState().setPortrait(d); say(true, 'Photo updated.'); }
    } catch (e: any) { say(false, e?.message ?? 'Could not use that photo.'); }
  };

  const doExport = async () => {
    try { await exportBackup(); say(true, Platform.OS === 'web' ? 'Backup downloaded.' : 'Backup ready to share.'); }
    catch { say(false, 'Could not create the backup.'); }
  };

  const reloadAfterRestore = async () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') { window.location.reload(); return; }
    await Promise.all([
      useLifeStore.getState().load(), useProgressStore.getState().load(), useSrsStore.getState().load(),
    ]);
    say(true, 'Backup restored.');
  };

  const stageRestore = (json: string) => setConfirmRestore(json);
  const chooseFile = async () => {
    try {
      const text = await pickTextFile();
      if (text) stageRestore(text);
    } catch (e: any) { say(false, e?.message ?? 'Could not read that file.'); }
  };
  const doRestore = async () => {
    const json = confirmRestore;
    setConfirmRestore(null);
    if (!json) return;
    const err = await restoreBackup(json);
    if (err) return say(false, err);
    await reloadAfterRestore();
  };

  const doReset = async () => {
    setConfirmReset(false);
    await AsyncStorage.multiRemove([StorageKeys.life, StorageKeys.lifePortrait]);
    await clearImages();
    await useLifeStore.getState().load();
    setDraftName('');
    say(true, 'Dashboard data cleared. Thai progress was not touched.');
  };

  return (
    <Screen
      title="Settings"
      subtitle="Everything here stays on this device"
      right={<Btn small ghost label="‹ BACK" onPress={back} />}
    >
      <Card>
        <SectionTitle>YOU</SectionTitle>
        <View style={s.photoRow}>
          <View style={s.photo}>
            {portrait ? <Image source={{ uri: portrait }} style={{ width: 84, height: 84 }} accessibilityLabel="Your portrait" /> : <Text style={{ fontSize: 34 }}>🙂</Text>}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <Btn small label={portrait ? 'CHANGE PHOTO' : 'ADD PHOTO'} onPress={changePhoto} />
            {portrait && <Btn small ghost label="REMOVE PHOTO" onPress={() => useLifeStore.getState().setPortrait(null)} />}
          </View>
        </View>
        <Field label="NAME" value={draftName} onChangeText={t => { setDraftName(t); setNameSaved(false); }} maxLength={40} placeholder="what should the dashboard call you?" />
        <Btn label={nameSaved ? '✓ SAVED' : 'SAVE NAME'} onPress={() => { useLifeStore.getState().setName(draftName); setNameSaved(true); }} />
      </Card>

      <Card>
        <SectionTitle>DOCUMENTS</SectionTitle>
        <Text style={s.p}>Passport, visa, licence and other papers — with pictures.</Text>
        <Btn label="MY DOCUMENTS ›" onPress={() => router.push('/documents')} />
      </Card>

      <Card>
        <SectionTitle>BACKUP</SectionTitle>
        <Text style={s.p}>
          Your data is stored only in this browser. If you clear site data or switch device it is gone — so save a
          backup file now and then. It includes your dashboard, your Thai progress and every picture (dogs, passport, documents).
        </Text>
        <Btn label="DOWNLOAD BACKUP" onPress={doExport} />
        {Platform.OS === 'web' ? (
          <Btn ghost label="RESTORE FROM FILE…" onPress={chooseFile} />
        ) : (
          <>
            <Field label="PASTE BACKUP TEXT" value={pasted} onChangeText={setPasted} multiline />
            <Btn ghost label="RESTORE" onPress={() => pasted.trim() && stageRestore(pasted)} disabled={!pasted.trim()} />
          </>
        )}
        {confirmRestore !== null && (
          <View style={s.warn} accessibilityRole="alert">
            <Text style={s.warnText}>Restoring replaces everything currently on this device. Continue?</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn small label="YES, RESTORE" color={Colors.rose} onPress={doRestore} />
              <Btn small ghost label="CANCEL" onPress={() => setConfirmRestore(null)} />
            </View>
          </View>
        )}
      </Card>

      <Card>
        <SectionTitle>THAI TARGETS</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field label="XP / DAY" value={tXp} onChangeText={setTXp} numeric />
          <Field label="WORDS TO MASTER" value={tWords} onChangeText={setTWords} numeric />
        </View>
        <ErrorText>{tErr}</ErrorText>
        <Btn label={tSaved ? '✓ SAVED' : 'SAVE THAI TARGETS'} onPress={saveThai} />
        <Text style={s.p}>Health, money and dog targets are on their own tabs.</Text>
      </Card>

      <Card>
        <SectionTitle>DANGER ZONE</SectionTitle>
        {!confirmReset ? (
          <Btn ghost label="CLEAR DASHBOARD DATA" onPress={() => setConfirmReset(true)} />
        ) : (
          <View style={s.warn} accessibilityRole="alert">
            <Text style={s.warnText}>This deletes all health, money and dog data, your documents and pictures, your targets and your photo. Thai progress is kept. Download a backup first if unsure.</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn small label="YES, DELETE IT" color={Colors.rose} onPress={doReset} />
              <Btn small ghost label="CANCEL" onPress={() => setConfirmReset(false)} />
            </View>
          </View>
        )}
      </Card>

      {msg && <Text style={[s.msg, { color: msg.ok ? Colors.jade : Colors.wrong }]} accessibilityRole="alert">{msg.text}</Text>}
    </Screen>
  );
}

const s = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { width: 84, height: 84, borderRadius: 42, overflow: 'hidden', borderWidth: 3, borderColor: Colors.borderStrong, backgroundColor: Colors.bgInset, alignItems: 'center', justifyContent: 'center' },
  p: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body, lineHeight: 19 },
  warn: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 2, borderColor: Colors.wrong, backgroundColor: Colors.wrongBg },
  warnText: { color: Colors.text, fontSize: 13, fontFamily: Fonts.body, lineHeight: 18 },
  msg: { fontSize: 14, fontFamily: Fonts.body, fontWeight: '700', textAlign: 'center' },
});
