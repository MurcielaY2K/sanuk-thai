import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import LearnTab from './LearnTab';
import PracticeTab from './PracticeTab';
import DatabaseTab from './DatabaseTab';
import LevelPicker from '../LevelPicker';
import { Chip } from '../life/ui';
import { useProgressStore } from '../../store/progressStore';
import { ATTR_BY_ID } from '../../lib/life';
import { track } from '../../lib/analytics';
import { Colors } from '../../constants/colors';

type Sub = 'path' | 'practice' | 'words';

// Everything Thai in one tab: the lesson path, flashcard/writing practice and
// the word database.
export default function ThaiTab() {
  const [sub, setSub] = useState<Sub>('path');
  const { skillLevel, setSkillLevel, isLoaded } = useProgressStore();

  // Lessons are tailored to the learner's level, so ask once, on first entry.
  if (isLoaded && skillLevel === null) {
    return <LevelPicker onPick={(l) => { track('level_picked', { level: l }); setSkillLevel(l); }} />;
  }

  return (
    <View style={s.root}>
      <View style={s.seg} accessibilityRole="tablist">
        {([['path', 'Path'], ['practice', 'Practice'], ['words', 'Words']] as [Sub, string][]).map(([id, label]) => (
          <Chip key={id} label={label} active={sub === id} color={ATTR_BY_ID.intelligence.color} onPress={() => setSub(id)} />
        ))}
      </View>
      <View style={{ flex: 1 }}>
        {sub === 'path' && <LearnTab />}
        {sub === 'practice' && <PracticeTab />}
        {sub === 'words' && <DatabaseTab />}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  seg: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
});
