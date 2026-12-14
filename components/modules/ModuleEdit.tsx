import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Chip, Field } from '../life/ui';
import { SubTitle, mstyles as m, Accent } from './shared';
import { useLifeStore } from '../../store/lifeStore';
import { ATTRS, ModuleView } from '../../lib/life';
import { Colors } from '../../constants/colors';

// The ✎ panel on a section: rename it, move it to another attribute, change
// its order, hide it (or delete it, if you made it).
export default function ModuleEdit({ mod, accent, onDone }: { mod: ModuleView; accent: Accent; onDone: () => void }) {
  const st = useLifeStore.getState();
  const [name, setName] = useState(mod.title);
  const [confirm, setConfirm] = useState(false);
  const tracker = mod.kind === 'tracker';
  return (
    <View style={{ gap: 10, padding: 12, borderRadius: 12, borderWidth: 2, borderColor: accent.color, backgroundColor: Colors.card }}>
      <SubTitle>EDIT THIS SECTION</SubTitle>
      <View style={[m.row, { alignItems: 'flex-end' }]}>
        <Field label="NAME" value={name} onChangeText={setName} maxLength={40} placeholder={mod.defaultTitle} onSubmit={() => st.renameModule(mod.id, name)} />
        <Btn small label="RENAME" accessibilityLabel={`Rename ${mod.title}`} color={accent.color} onPress={() => st.renameModule(mod.id, name)} />
      </View>
      <SubTitle>MOVE TO</SubTitle>
      <View style={m.chips}>
        {ATTRS.map(a => (
          <Chip key={a.id} label={`${a.emoji} ${a.label}`} active={a.id === mod.attr} color={a.color}
            onPress={() => { if (a.id !== mod.attr) { st.setModuleAttr(mod.id, a.id); onDone(); } }} />
        ))}
      </View>
      <SubTitle>ORDER</SubTitle>
      <View style={m.chips}>
        <Btn small ghost label="▲ MOVE UP" accessibilityLabel={`Move ${mod.title} up`} onPress={() => st.moveModule(mod.id, -1)} />
        <Btn small ghost label="▼ MOVE DOWN" accessibilityLabel={`Move ${mod.title} down`} onPress={() => st.moveModule(mod.id, 1)} />
      </View>
      <View style={m.chips}>
        {!tracker && <Btn small ghost label="HIDE THIS SECTION" accessibilityLabel={`Hide ${mod.title}`} onPress={() => { st.setModuleHidden(mod.id, true); onDone(); }} />}
        {tracker && (
          <Btn small ghost label={confirm ? 'REALLY DELETE IT?' : 'DELETE TRACKER'} accessibilityLabel={confirm ? `Confirm delete ${mod.title}` : `Delete ${mod.title}`}
            onPress={() => { if (confirm) st.deleteTracker(mod.id); else setConfirm(true); }} />
        )}
        <Btn small ghost label="DONE" onPress={onDone} />
      </View>
      {tracker && confirm && <Text style={m.dim}>This deletes the tracker and everything you logged in it.</Text>}
    </View>
  );
}
