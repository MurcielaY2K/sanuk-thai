import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Modal, Platform } from 'react-native';
import { Card, SectionTitle, Btn, Chip, Field, Empty, ErrorText } from './ui';
import { useLifeStore, docImageKey } from '../../store/lifeStore';
import { useStoredImage } from '../../lib/useImage';
import { pickDocument } from '../../lib/photo';
import { DocItem, DocKind, docStatus, dayKey, addDays, isValidDay } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

export interface KindDef { id: DocKind; label: string; icon: string; expiresLabel: string; dateLabel: string }

export const ME_KINDS: KindDef[] = [
  { id: 'passport',  label: 'Passport',        icon: '🛂', dateLabel: 'ISSUED',  expiresLabel: 'EXPIRES' },
  { id: 'visa',      label: 'Visa',            icon: '🛃', dateLabel: 'ISSUED',  expiresLabel: 'EXPIRES' },
  { id: 'licence',   label: 'Driving licence', icon: '🪪', dateLabel: 'ISSUED',  expiresLabel: 'EXPIRES' },
  { id: 'id',        label: 'ID card',         icon: '🆔', dateLabel: 'ISSUED',  expiresLabel: 'EXPIRES' },
  { id: 'insurance', label: 'Insurance',       icon: '🛡️', dateLabel: 'STARTS',  expiresLabel: 'ENDS' },
  { id: 'other',     label: 'Other',           icon: '📄', dateLabel: 'DATE',    expiresLabel: 'EXPIRES' },
];
export const DOG_KINDS: KindDef[] = [
  { id: 'vaccine',  label: 'Vaccination',    icon: '💉', dateLabel: 'GIVEN ON',  expiresLabel: 'NEXT DUE' },
  { id: 'medical',  label: 'Vet / medical',  icon: '🩺', dateLabel: 'DATE',      expiresLabel: 'FOLLOW-UP' },
  { id: 'pedigree', label: 'Pedigree',       icon: '📜', dateLabel: 'DATE',      expiresLabel: 'EXPIRES' },
  { id: 'other',    label: 'Other',          icon: '📄', dateLabel: 'DATE',      expiresLabel: 'EXPIRES' },
];

function Thumb({ doc, blur, onPress }: { doc: DocItem; blur: boolean; onPress: () => void }) {
  const uri = useStoredImage(docImageKey(doc.id), doc.hasImage);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={doc.hasImage ? `View picture of ${doc.title}` : `No picture for ${doc.title}`}
      onPress={onPress}
      disabled={!doc.hasImage}
      activeOpacity={0.8}
      style={s.thumb}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={[{ width: 64, height: 64 }, blur && Platform.OS === 'web' ? ({ filter: 'blur(9px)' } as any) : null]}
          blurRadius={blur && Platform.OS !== 'web' ? 14 : 0}
          resizeMode="cover"
        />
      ) : <Text style={{ fontSize: 24, opacity: doc.hasImage ? 0.4 : 0.25 }}>{doc.hasImage ? '⏳' : '📷'}</Text>}
    </TouchableOpacity>
  );
}

function Viewer({ doc, onClose }: { doc: DocItem | null; onClose: () => void }) {
  const uri = useStoredImage(doc ? docImageKey(doc.id) : null, !!doc);
  const download = () => {
    if (Platform.OS !== 'web' || !uri || !doc) return;
    const a = document.createElement('a');
    a.href = uri;
    a.download = `${doc.title.replace(/[^\w\-]+/g, '_') || 'document'}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <Modal visible={!!doc} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.viewer}>
        <Text style={s.viewerTitle} accessibilityRole="header">{doc?.title}</Text>
        <View style={s.viewerImgWrap}>
          {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel={`Picture of ${doc?.title}`} /> : <Text style={{ color: '#fff' }}>Loading…</Text>}
        </View>
        <View style={s.viewerBtns}>
          {Platform.OS === 'web' && <Btn small label="DOWNLOAD" onPress={download} disabled={!uri} />}
          <Btn small ghost label="CLOSE" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

export default function DocManager({ owner, kinds, sensitive, emptyText }: {
  owner: string; kinds: KindDef[]; sensitive?: boolean; emptyText: string;
}) {
  const docs = useLifeStore(st => st.docs).filter(d => d.owner === owner);
  const dogs = useLifeStore(st => st.dogs);
  const reminders = useLifeStore(st => st.reminders);
  const today = dayKey();
  const kindOf = (k: DocKind) => kinds.find(x => x.id === k) ?? kinds[kinds.length - 1];

  const [open, setOpen] = useState<DocItem | null>(null);
  const [form, setForm] = useState<null | { id: string | null }>(null);
  const [kind, setKind] = useState<DocKind>(kinds[0].id);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [expires, setExpires] = useState('');
  const [number, setNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [image, setImage] = useState<string | null | undefined>(undefined);   // undefined = unchanged, null = remove
  const [hadImage, setHadImage] = useState(false);
  const [remind, setRemind] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const kd = kindOf(kind);

  const startAdd = () => {
    setForm({ id: null }); setKind(kinds[0].id); setTitle(kinds[0].label); setDate(''); setExpires(''); setNumber(''); setNotes('');
    setImage(undefined); setHadImage(false); setRemind(true); setErr(null);
  };
  const startEdit = (d: DocItem) => {
    setForm({ id: d.id }); setKind(d.kind); setTitle(d.title); setDate(d.date ?? ''); setExpires(d.expires ?? ''); setNumber(d.number); setNotes(d.notes);
    setImage(undefined); setHadImage(d.hasImage); setRemind(true); setErr(null); setConfirmDel(null);
  };
  const pickKind = (k: KindDef) => {
    // keep a title you typed yourself; swap it only while it is still the default
    if (!title.trim() || kinds.some(x => x.label === title)) setTitle(k.label);
    setKind(k.id);
  };
  const choosePicture = async () => {
    setErr(null);
    try {
      const data = await pickDocument();
      if (data) setImage(data);
    } catch (e: any) { setErr(e?.message ?? 'Could not use that picture.'); }
  };

  const save = async () => {
    if (!form || busy) return;
    const d = date.trim(), x = expires.trim();
    if (d && !isValidDay(d)) return setErr('Dates must look like 2026-12-31.');
    if (x && !isValidDay(x)) return setErr('Dates must look like 2026-12-31.');
    setBusy(true);
    const fields = { owner, kind, title, date: d || null, expires: x || null, number, notes };
    const e = form.id
      ? await useLifeStore.getState().updateDoc(form.id, fields, image)
      : await useLifeStore.getState().addDoc(fields, image ?? null);
    setBusy(false);
    if (e) return setErr(e);
    // A vaccine with a "next due" date can also set the reminder for you.
    if (owner !== 'me' && remind && x && (kind === 'vaccine' || kind === 'medical') && dogs.some(g => g.id === owner)) {
      const st = useLifeStore.getState();
      const existing = reminders.find(r => r.dogId === owner && r.title.toLowerCase() === title.trim().toLowerCase());
      if (existing) st.updateReminder(existing.id, { title: existing.title, due: x, everyDays: existing.everyDays });
      else st.addReminder({ dogId: owner, title: title.trim(), due: x, everyDays: null });
    }
    setForm(null);
  };

  const sorted = [...docs].sort((a, b) => {
    const ka = kinds.findIndex(k => k.id === a.kind), kb = kinds.findIndex(k => k.id === b.kind);
    if (ka !== kb) return ka - kb;
    return (b.date ?? '') < (a.date ?? '') ? -1 : 1;
  });

  return (
    <View style={{ gap: 12 }}>
      <Viewer doc={open} onClose={() => setOpen(null)} />

      {sorted.length === 0 && !form && <Empty>{emptyText}</Empty>}
      {sorted.map(d => {
        const kdef = kindOf(d.kind);
        const st = docStatus(d, today);
        const col = st.level === 'expired' ? Colors.wrong : st.level === 'soon' ? Colors.amber : Colors.textDim;
        const when = st.days === null ? null
          : st.level === 'expired' ? `${kdef.expiresLabel.toLowerCase()} ${-st.days} day${st.days === -1 ? '' : 's'} ago`
          : st.days === 0 ? `${kdef.expiresLabel.toLowerCase()} today` : `${kdef.expiresLabel.toLowerCase()} in ${st.days} day${st.days === 1 ? '' : 's'}`;
        return (
          <Card key={d.id} style={{ gap: 8 }}>
            <View style={s.row}>
              <Thumb doc={d} blur={!!sensitive} onPress={() => setOpen(d)} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.title}>{kdef.icon}  {d.title}</Text>
                {!!d.number && <Text style={s.dim}>No. {d.number}</Text>}
                {!!d.date && <Text style={s.dim}>{kdef.dateLabel.toLowerCase()} {d.date}</Text>}
                {!!d.expires && <Text style={[s.dim, { color: col }, st.level !== 'ok' && { fontWeight: '700' }]}>{when} · {d.expires}</Text>}
                {!!d.notes && <Text style={s.dim}>{d.notes}</Text>}
                {!d.hasImage && <Text style={s.fine}>no picture added</Text>}
              </View>
            </View>
            <View style={s.btns}>
              {d.hasImage && <Btn small label={sensitive ? 'REVEAL' : 'VIEW'} accessibilityLabel={`${sensitive ? 'Reveal' : 'View'} ${d.title}`} onPress={() => setOpen(d)} />}
              <Btn small ghost label="EDIT" accessibilityLabel={`Edit ${d.title}`} onPress={() => startEdit(d)} />
              <Btn small ghost label={confirmDel === d.id ? 'REALLY DELETE?' : 'DELETE'} accessibilityLabel={confirmDel === d.id ? `Confirm delete ${d.title}` : `Delete ${d.title}`}
                onPress={() => { if (confirmDel === d.id) { useLifeStore.getState().deleteDoc(d.id); setConfirmDel(null); } else setConfirmDel(d.id); }} />
            </View>
          </Card>
        );
      })}

      {form ? (
        <Card>
          <SectionTitle>{form.id ? 'EDIT DOCUMENT' : 'ADD A DOCUMENT'}</SectionTitle>
          <View style={s.chips}>{kinds.map(k => <Chip key={k.id} label={`${k.icon} ${k.label}`} active={kind === k.id} onPress={() => pickKind(k)} />)}</View>
          <Field label="TITLE" value={title} onChangeText={setTitle} maxLength={60} />
          <View style={s.two}>
            <Field label={`${kd.dateLabel} (YYYY-MM-DD)`} value={date} onChangeText={setDate} maxLength={10} placeholder="optional" />
            <Field label={`${kd.expiresLabel} (YYYY-MM-DD)`} value={expires} onChangeText={setExpires} maxLength={10} placeholder="optional" />
          </View>
          <View style={s.chips}>
            {[['+6m', 183], ['+1y', 365], ['+3y', 1096], ['+5y', 1826], ['+10y', 3652]].map(([l, n]) =>
              <Chip key={l as string} label={`${kd.expiresLabel.toLowerCase()} ${l}`} active={false} onPress={() => setExpires(addDays(dayKey(), n as number))} />)}
          </View>
          <Field label="NUMBER / BATCH" value={number} onChangeText={setNumber} maxLength={40} placeholder="optional" />
          <Field label="NOTES" value={notes} onChangeText={setNotes} maxLength={300} placeholder="optional" />
          {owner !== 'me' && (kind === 'vaccine' || kind === 'medical') && (
            <Chip label={remind ? '✓ Remind me when it is due' : 'Don’t set a reminder'} active={remind} onPress={() => setRemind(r => !r)} />
          )}
          <View style={s.picRow}>
            <Btn small label={image || (hadImage && image === undefined) ? 'REPLACE PICTURE' : 'ADD PICTURE'} onPress={choosePicture} />
            {(image || (hadImage && image === undefined)) && <Btn small ghost label="REMOVE PICTURE" onPress={() => setImage(null)} />}
            <Text style={s.fine}>{image ? '✓ new picture ready' : image === null ? 'picture will be removed' : hadImage ? 'current picture kept' : 'no picture yet'}</Text>
          </View>
          <ErrorText>{err}</ErrorText>
          <Btn label={busy ? 'SAVING…' : 'SAVE'} onPress={save} disabled={busy} />
          <Btn ghost label="CANCEL" onPress={() => { setForm(null); setErr(null); }} />
        </Card>
      ) : (
        <Btn label="+ ADD" accessibilityLabel="Add a document" onPress={startAdd} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumb: { width: 64, height: 64, borderRadius: 10, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.bgInset, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { color: Colors.text, fontSize: 15, fontFamily: Fonts.body, fontWeight: '700' },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  fine: { color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.body },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  two: { flexDirection: 'row', gap: 10 },
  picRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(10,9,6,0.94)', padding: 16, gap: 12, justifyContent: 'center' },
  viewerTitle: { color: '#fff', fontSize: 16, fontFamily: Fonts.body, fontWeight: '700', textAlign: 'center' },
  viewerImgWrap: { flex: 1, maxHeight: '80%', alignItems: 'center', justifyContent: 'center' },
  viewerBtns: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
});
