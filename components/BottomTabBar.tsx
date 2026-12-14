import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { Colors } from '../constants/colors';
import { Fonts } from '../constants/typography';
import PixelEmoji from './PixelEmoji';
import HomeGlyph from './HomeGlyph';
import { ATTRS, AttrId } from '../lib/life';

export type TabId = 'home' | AttrId;

interface Props {
  active: TabId;
  onPress: (id: TabId) => void;
}

// Home, then the seven attributes with their three-letter codes, like a hotbar.
export default function BottomTabBar({ active, onPress }: Props) {
  const tabs: { id: TabId; label: string; name: string; color: string; icon: string | null }[] = [
    { id: 'home', label: 'HOME', name: 'Home', color: Colors.ember, icon: null },
    ...ATTRS.map(a => ({ id: a.id as TabId, label: a.short, name: a.label, color: a.color, icon: a.emoji })),
  ];
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map(tab => {
        const isActive = tab.id === active;
        return (
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityLabel={tab.name}
            accessibilityState={{ selected: isActive }}
            aria-selected={isActive}
            key={tab.id}
            style={styles.tab}
            onPress={() => onPress(tab.id)}
            activeOpacity={0.7}
          >
            {isActive && <View style={[styles.indicator, { backgroundColor: tab.color }]} />}
            <View style={[styles.iconWrap, !isActive && styles.iconDim]}>
              {tab.icon === null ? <HomeGlyph size={26} active={isActive} /> : <PixelEmoji emoji={tab.icon} size={22} />}
            </View>
            <Text style={[styles.label, { color: isActive ? tab.color : Colors.textMuted }]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderTopWidth: 2,
    borderTopColor: Colors.borderStrong,
    paddingBottom: 18,
    paddingTop: 8,
    ...(Platform.OS === 'web' ? { boxShadow: '0 -4px 16px rgba(23,21,15,0.08)' } as any : {}),
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, position: 'relative', paddingTop: 6, minWidth: 0 },
  indicator: { position: 'absolute', top: -8, left: '14%', right: '14%', height: 3, borderRadius: 2 },
  iconWrap: { height: 28, alignItems: 'center', justifyContent: 'center' },
  iconDim: { opacity: 0.55 },
  label: { fontSize: 8, fontFamily: Fonts.hud, letterSpacing: 0.5 },
});
