import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Btn, Field, Empty, ErrorText } from '../life/ui';
import { SubTitle, mstyles as m, Accent } from './shared';
import { useLife } from '../../lib/useLife';
import { useLifeStore } from '../../store/lifeStore';
import { AttrId, addDays, eachDay, taskActiveOn } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

// The "repeat every day" tick used when adding or editing a task.
export function RepeatTick({ value, onChange, color }: { value: boolean; onChange: (v: boolean) => void; color: string }) {
  return (
    <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel="Repeat every day" accessibilityState={{ checked: value }} aria-checked={value}
      onPress={() => onChange(!value)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: value ? Colors.borderStrong : Colors.border, backgroundColor: value ? color : Colors.card, alignItems: 'center', justifyContent: 'center' }}>
        {value && <Text style={{ color: Colors.onBrand, fontSize: 14, fontWeight: '800' }}>✓</Text>}
      </View>
      <Text style={{ color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '600' }}>🔁 Repeat every day</Text>
    </TouchableOpacity>
  );
}

// The tasks of one attribute: add your own (one-off or repeating) and tick them off.
// (Automatic ones from the trackers below are listed too, read-only.)
export default function TasksSection({ attr, accent }: { attr: AttrId; accent: Accent }) {
  const { life, today, quests } = useLife();
  const st = useLifeStore.getState();
  const mine = life.tasks.filter(k => k.attr === attr && taskActiveOn(k, today));
  const auto = quests.filter(q => q.attr === attr && !q.taskId);
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [draftRepeat, setDraftRepeat] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const add = () => { const e = st.addTask(attr, title, repeat); setErr(e); if (!e) setTitle(''); };
  const week = eachDay(addDays(today, -6), today);

  return (
    <View style={m.stack}>
      {mine.length === 0 && <Empty>No tasks here yet. Add one — tick “Repeat every day” if it should come back.</Empty>}
      {mine.map(k => {
        const done = k.done.includes(today);
        return (
          <View key={k.id} style={{ gap: 6 }}>
            {edit === k.id ? (
              <View style={{ gap: 8 }}>
                <Field label="TASK" value={draft} onChangeText={setDraft} maxLength={80} onSubmit={() => { const e = st.renameTask(k.id, draft, draftRepeat); if (!e) setEdit(null); }} />
                <RepeatTick value={draftRepeat} onChange={setDraftRepeat} color={accent.color} />
                <View style={m.chips}>
                  <Btn small label="SAVE" color={accent.color} onPress={() => { const e = st.renameTask(k.id, draft, draftRepeat); if (!e) setEdit(null); }} />
                  <Btn small ghost label="CANCEL" onPress={() => setEdit(null)} />
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TouchableOpacity
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${k.title}. ${done ? 'Done today' : 'Not done today'}`}
                  accessibilityState={{ checked: done }}
                  aria-checked={done}
                  onPress={() => st.toggleTask(k.id)}
                  activeOpacity={0.7}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}
                >
                  <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: done ? Colors.borderStrong : Colors.border, backgroundColor: done ? accent.color : Colors.card, alignItems: 'center', justifyContent: 'center' }}>
                    {done && <Text style={{ color: Colors.onBrand, fontSize: 15, fontWeight: '800' }}>✓</Text>}
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[{ color: Colors.text, fontSize: 15, fontFamily: Fonts.body, fontWeight: '600' }, done && { color: Colors.textMuted, textDecorationLine: 'line-through' }]}>{k.repeat ? '🔁 ' : ''}{k.title}</Text>
                    {k.repeat && <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={`Last 7 days: ${week.filter(d => k.done.includes(d)).length} done`}>
                      {week.map(d => <View key={d} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: k.done.includes(d) ? accent.color : d < k.createdDay ? 'transparent' : Colors.border, borderWidth: d < k.createdDay ? 1 : 0, borderColor: Colors.border }} />)}
                    </View>}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Rename ${k.title}`} onPress={() => { setEdit(k.id); setDraft(k.title); setDraftRepeat(k.repeat); setConfirm(null); }} style={{ minWidth: 34, height: 34, alignItems: 'center', justifyContent: 'center' }} activeOpacity={0.7}>
                  <Text style={{ color: Colors.textMuted, fontSize: 14, fontWeight: '700' }}>✎</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={confirm === k.id ? `Confirm delete ${k.title}` : `Delete ${k.title}`}
                  onPress={() => { if (confirm === k.id) { st.deleteTask(k.id); setConfirm(null); } else setConfirm(k.id); }} style={{ minWidth: 34, height: 34, alignItems: 'center', justifyContent: 'center' }} activeOpacity={0.7}>
                  <Text style={{ color: confirm === k.id ? Colors.wrong : Colors.textMuted, fontSize: 13, fontWeight: '700' }}>{confirm === k.id ? 'Delete?' : '✕'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );
      })}

      <View style={[m.row, { alignItems: 'flex-end' }]}>
        <Field label="NEW TASK" value={title} onChangeText={t => { setTitle(t); setErr(null); }} maxLength={80} placeholder="e.g. Call a friend" onSubmit={add} />
        <Btn small label="ADD" accessibilityLabel="Add task" color={accent.color} onPress={add} />
      </View>
      <RepeatTick value={repeat} onChange={setRepeat} color={accent.color} />
      <ErrorText>{err}</ErrorText>

      {auto.length > 0 && (
        <View style={{ gap: 4 }}>
          <SubTitle>AUTOMATIC · FROM THE SECTIONS BELOW</SubTitle>
          {auto.map(q => (
            <View key={q.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 }}>
              <Text style={{ fontSize: 14, color: q.done ? accent.dark : Colors.textMuted }}>{q.done ? '✓' : '○'}</Text>
              <Text style={[m.dim, { flex: 1 }, q.done && { textDecorationLine: 'line-through' }]}>{q.title}</Text>
              <Text style={m.dim}>{q.progress}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
