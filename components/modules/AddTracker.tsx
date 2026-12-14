import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Chip, Field, ErrorText, parseNum } from '../life/ui';
import { SubTitle, mstyles as m, Accent } from './shared';
import { useLifeStore } from '../../store/lifeStore';
import { AttrId } from '../../lib/life';

const EMOJIS = ['📈', '🎨', '🎸', '✍️', '📚', '💬', '🤝', '📞', '💼', '🧘', '🧩', '🎯'];

// Create a tracker for anything with a number: minutes drawn, calls made, pages written…
export default function AddTracker({ attr, accent }: { attr: AttrId; accent: Accent }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('📈');
  const [unit, setUnit] = useState('');
  const [target, setTarget] = useState('');
  const [period, setPeriod] = useState<'day' | 'week'>('day');
  const [dir, setDir] = useState<'atLeast' | 'atMost'>('atLeast');
  const [err, setErr] = useState<string | null>(null);
  const add = () => {
    const n = parseNum(target);
    if (n === null || Number.isNaN(n) || n <= 0) return setErr('The target must be a number above 0.');
    const e = useLifeStore.getState().addTracker({ name, emoji, unit, target: n, period, direction: dir, attr });
    setErr(e);
    if (!e) { setName(''); setUnit(''); setTarget(''); }
  };
  return (
    <View style={m.stack}>
      <Field label="WHAT DO YOU WANT TO TRACK?" value={name} onChangeText={setName} maxLength={30} placeholder="e.g. Drawing, Cold calls, Pages written" />
      <View style={m.chips}>{EMOJIS.map(e => <Chip key={e} label={e} active={emoji === e} color={accent.color} onPress={() => setEmoji(e)} />)}</View>
      <SubTitle>THE GOAL</SubTitle>
      <View style={m.chips}>
        <Chip label="At least" active={dir === 'atLeast'} color={accent.color} onPress={() => setDir('atLeast')} />
        <Chip label="No more than" active={dir === 'atMost'} color={accent.color} onPress={() => setDir('atMost')} />
        <Chip label="per day" active={period === 'day'} color={accent.color} onPress={() => setPeriod('day')} />
        <Chip label="per week" active={period === 'week'} color={accent.color} onPress={() => setPeriod('week')} />
      </View>
      <View style={m.row}>
        <Field label="TARGET" value={target} onChangeText={setTarget} numeric placeholder="e.g. 30" onSubmit={add} />
        <Field label="UNIT" value={unit} onChangeText={setUnit} maxLength={12} placeholder="e.g. min" onSubmit={add} />
      </View>
      <ErrorText>{err}</ErrorText>
      <Btn label="ADD TRACKER" color={accent.color} onPress={add} />
    </View>
  );
}
