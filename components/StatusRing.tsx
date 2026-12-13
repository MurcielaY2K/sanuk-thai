import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from 'react-native';
import { Colors } from '../constants/colors';
import { Fonts } from '../constants/typography';
import { DOMAIN_META, Stat } from '../lib/life';
import PixelSprite from './PixelSprite';
import { SPRITES } from '../data/sprites';

// The home visual: your portrait inside a dotted ring, with one node per stat
// around it. The nodes are laid out in domain pairs (Thai on top, Health on
// the right, Money at the bottom, Dogs on the left).
const DOTS = 72;
const NODE = 34;
const LABEL_W = 74;

export default function StatusRing({ width, portrait, stats, score, onNode, onPortrait }: {
  width: number;
  portrait: string | null;
  stats: Stat[];
  score: number | null;
  onNode: (s: Stat) => void;
  onPortrait: () => void;
}) {
  const cx = width / 2, cy = width / 2;
  const D = width * 0.52, R = D / 2;
  const P = D * 0.76;                       // portrait diameter — leaves the dotted ring and nodes clear

  const dots = Array.from({ length: DOTS }, (_, i) => {
    const a = (i / DOTS) * Math.PI * 2;
    return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), big: i % 6 === 0 };
  });

  return (
    <View style={{ width, height: width, alignSelf: 'center' }}>
      {dots.map((d, i) => (
        <View key={i} pointerEvents="none" style={{
          position: 'absolute', left: d.x - (d.big ? 2 : 1.5), top: d.y - (d.big ? 2 : 1.5),
          width: d.big ? 4 : 3, height: d.big ? 4 : 3, borderRadius: 2,
          backgroundColor: Colors.borderStrong, opacity: d.big ? 0.55 : 0.3,
        }} />
      ))}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={portrait ? 'Change your photo' : 'Add your photo'}
        onPress={onPortrait}
        activeOpacity={0.85}
        style={[
          s.portrait,
          { width: P, height: P, borderRadius: P / 2, left: cx - P / 2, top: cy - P / 2 },
          Platform.OS === 'web' ? { boxShadow: `0 4px 0 0 ${Colors.borderStrong}` } as any : {},
        ]}
      >
        {portrait
          ? <Image source={{ uri: portrait }} style={{ width: P, height: P }} resizeMode="cover" accessibilityLabel="Your portrait" />
          : (
            <View style={s.placeholder}>
              <PixelSprite sprite={SPRITES.naga} size={P * 0.5} />
              <Text style={s.placeholderText}>＋ YOUR PHOTO</Text>
            </View>
          )}
      </TouchableOpacity>

      {score !== null && (
        <View pointerEvents="none" style={[s.scorePill, { left: cx - 38, top: cy + P / 2 - 20 }]}>
          <Text style={s.scoreText}>SCORE {score}</Text>
        </View>
      )}

      {stats.map((st, i) => {
        // pairs of nodes straddle the top, then run clockwise round the ring
        const theta = (-90 - 180 / stats.length + (360 / stats.length) * i) * Math.PI / 180;
        const c = Math.cos(theta), sn = Math.sin(theta);
        const nx = cx + R * c, ny = cy + R * sn;
        const lx = cx + c * (R + 18 + 36 * Math.abs(c));
        const ly = cy + sn * (R + 20 + 14 * Math.abs(sn));
        const meta = DOMAIN_META[st.domain];
        const label = `${st.label}: ${st.value}${st.score !== null ? `. Score ${st.score} out of 100` : '. Not enough data yet'}. ${st.hint}`;
        return (
          <React.Fragment key={st.id}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onNode(st)}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={[
                s.node,
                { left: nx - NODE / 2, top: ny - NODE / 2, backgroundColor: st.score === null ? Colors.bgInset : meta.color },
                st.score === null ? { borderColor: Colors.border } : null,
                Platform.OS === 'web' && st.score !== null ? { boxShadow: `0 2px 0 0 ${Colors.borderStrong}` } as any : {},
              ]}
            >
              <Text style={[s.nodeText, st.score === null && { color: Colors.textMuted }]}>{st.score === null ? '–' : st.score}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              onPress={() => onNode(st)}
              activeOpacity={0.7}
              style={[s.label, { left: lx - LABEL_W / 2, top: ly - 15 }]}
            >
              <Text style={[s.labelName, { color: meta.dark }]}>{st.label}</Text>
              <Text style={s.labelValue} numberOfLines={1}>{st.value}</Text>
            </TouchableOpacity>
          </React.Fragment>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  portrait: {
    position: 'absolute', overflow: 'hidden', borderWidth: 3, borderColor: Colors.borderStrong,
    backgroundColor: Colors.bgInset, alignItems: 'center', justifyContent: 'center',
  },
  placeholder: { alignItems: 'center', gap: 6 },
  placeholderText: { color: Colors.textDim, fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  scorePill: {
    position: 'absolute', width: 76, alignItems: 'center', paddingVertical: 3, borderRadius: 999,
    backgroundColor: Colors.borderStrong,
  },
  scoreText: { color: '#fff', fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1 },
  node: {
    position: 'absolute', width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 2,
    borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center',
  },
  nodeText: { color: Colors.onBrand, fontSize: 12, fontFamily: Fonts.hud },
  label: { position: 'absolute', width: LABEL_W, height: 30, alignItems: 'center', justifyContent: 'center' },
  labelName: { fontSize: 9, fontFamily: Fonts.hud, letterSpacing: 1 },
  labelValue: { color: Colors.textDim, fontSize: 11, fontFamily: Fonts.body },
});
