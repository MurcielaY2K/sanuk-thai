import React from 'react';
import { View, Platform } from 'react-native';
import PixelEmoji from './PixelEmoji';
import { useLifeStore } from '../store/lifeStore';
import { Colors } from '../constants/colors';

// The Home tab's icon is the home screen's own symbol: the faceted photo
// cut-out, showing your picture (or the placeholder bust until you add one).
const OUTLINE: [number, number][] = [
  [0.10, 0.16], [0.40, 0.00], [0.90, 0.07], [1.00, 0.50], [0.82, 0.96], [0.30, 1.00], [0.00, 0.60],
];
const POLY = `polygon(${OUTLINE.map(([x, y]) => `${(x * 100).toFixed(1)}% ${((1 - y) * 100).toFixed(1)}%`).join(',')})`;

export default function HomeGlyph({ size = 30, active }: { size?: number; active: boolean }) {
  const portrait = useLifeStore(s => s.portrait);
  if (Platform.OS !== 'web') return <PixelEmoji emoji="🏠" size={size} />;
  const inset = Math.max(2, Math.round(size * 0.09));
  const web = (o: object) => o as any;
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, transform: [{ rotate: '-6deg' }] }}
    >
      {/* ink edge */}
      <View style={web({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: active ? Colors.ember : Colors.borderStrong, clipPath: POLY })} />
      {/* picture */}
      <View style={web({
        position: 'absolute', left: inset, top: inset, right: inset, bottom: inset, clipPath: POLY, overflow: 'hidden',
        backgroundColor: '#cfc4fa',
        backgroundImage: portrait ? `url(${portrait})` : 'linear-gradient(135deg, #cfc4fa, #f6c2d2)',
        backgroundSize: 'cover', backgroundPosition: 'center',
      })}>
        {!portrait && (
          <>
            <View style={{ position: 'absolute', left: '36%', top: '20%', width: '28%', height: '28%', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.85)' }} />
            <View style={{ position: 'absolute', left: '18%', top: '56%', width: '64%', height: '60%', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.85)' }} />
          </>
        )}
      </View>
    </View>
  );
}
