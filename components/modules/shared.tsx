import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useUiStore } from '../../store/uiStore';
import { useToday } from '../../lib/useLife';
import { addDays, parseDay } from '../../lib/life';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';

export interface Accent { color: string; dark: string }

export const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const weekLabel = (d: string) => WD[parseDay(d).getDay()];

// The day the logging sections are showing — shared, so one change moves them all.
export function useViewDay() {
  const today = useToday();
  const back = useUiStore(s => s.back);
  const day = addDays(today, -back);
  return { today, back, day };
}

export function DayNav({ accent }: { accent: Accent }) {
  const { day, back } = useViewDay();
  const setBack = useUiStore(s => s.setBack);
  const label = back === 0 ? 'Today' : back === 1 ? 'Yesterday'
    : parseDay(day).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <View style={s.row} accessibilityRole="toolbar" accessibilityLabel="Day being logged">
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => setBack(back + 1)} disabled={back >= 365} style={[s.btn, back >= 365 && { opacity: 0.3 }]} activeOpacity={0.7}>
        <Text style={s.arrow}>‹</Text>
      </TouchableOpacity>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={[s.name, { color: accent.dark }]} accessibilityLiveRegion="polite">{label}</Text>
        <Text style={s.dim}>{day}{back > 0 ? ' · editing a past day' : ''}</Text>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next day" onPress={() => setBack(back - 1)} disabled={back === 0} style={[s.btn, back === 0 && { opacity: 0.3 }]} activeOpacity={0.7}>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
    </View>
  );
}

export function SubTitle({ children }: { children: React.ReactNode }) {
  return <Text style={s.sub}>{children}</Text>;
}

export const mstyles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body, lineHeight: 17 },
  strong: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  k: { color: Colors.textDim, fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  big: { fontSize: 34, fontFamily: Fonts.hud },
  fine: { color: Colors.textMuted, fontSize: 11, fontFamily: Fonts.body, lineHeight: 15 },
  ok: { color: Colors.jade, fontSize: 11, fontFamily: Fonts.hud },
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: Colors.borderStrong, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 26, color: Colors.text, lineHeight: 30 },
  name: { fontSize: 17, fontFamily: Fonts.display, fontWeight: '700' },
  dim: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body },
  sub: { color: Colors.textDim, fontSize: 10, fontFamily: Fonts.hud, letterSpacing: 1.5, marginTop: 2 },
});
