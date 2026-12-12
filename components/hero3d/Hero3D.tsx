import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import StatusRing from '../StatusRing';
import { HeroScene, HeroData, webglAvailable } from './HeroScene';
import { DOMAIN_META, Quest, Stat } from '../../lib/life';

interface Props {
  width: number;
  height: number;
  stats: Stat[];
  quests: Quest[];
  portrait: string | null;
  level: number;
  levelPct: number;
  score: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  onPortrait: () => void;
}

// The 3D home hero on the web; the flat ring everywhere else (native, or a
// browser without WebGL, or ?flat=1 to force it).
export default function Hero3D(p: Props) {
  const [flat, setFlat] = useState(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return true;
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('flat')) return true;
    return !webglAvailable();
  });

  if (flat) {
    return (
      <StatusRing
        width={Math.min(p.width, 420)}
        portrait={p.portrait}
        stats={p.stats}
        score={p.score}
        onPortrait={p.onPortrait}
        onNode={(st) => (st.id === p.selectedId ? p.onOpen(st.id) : p.onSelect(st.id))}
      />
    );
  }
  return <Scene3D {...p} onFail={() => setFlat(true)} />;
}

function Scene3D({ onFail, ...p }: Props & { onFail: () => void }) {
  const hostRef = useRef<View>(null);
  const sceneRef = useRef<HeroScene | null>(null);
  // Callbacks change identity every render; the scene always calls the latest.
  const cbRef = useRef(p);
  cbRef.current = p;

  const data: HeroData = useMemo(() => ({
    stats: p.stats.map(s => ({
      id: s.id, label: s.label, value: s.value, hint: s.hint, score: s.score,
      color: DOMAIN_META[s.domain].color, dark: DOMAIN_META[s.domain].dark,
      aria: `${s.label}: ${s.value}. ${s.score !== null ? `Score ${s.score} out of 100` : 'Not enough data yet'}. ${s.hint}`,
    })),
    portrait: p.portrait,
    quests: p.quests.map(q => ({ done: q.done, color: DOMAIN_META[q.domain].color })),
    level: p.level, levelPct: p.levelPct, score: p.score, selectedId: p.selectedId,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [JSON.stringify([p.stats, p.quests, p.portrait ? p.portrait.length + p.portrait.slice(-24) : null, p.level, p.levelPct, p.score, p.selectedId])]);

  useEffect(() => {
    const el = hostRef.current as unknown as HTMLElement | null;
    if (!el) return;
    let scene: HeroScene;
    try {
      scene = new HeroScene(el, {
        onSelect: id => cbRef.current.onSelect(id),
        onOpen: id => cbRef.current.onOpen(id),
        onPortrait: () => cbRef.current.onPortrait(),
      });
    } catch {
      onFail();
      return;
    }
    sceneRef.current = scene;
    scene.setData(data);
    return () => { scene.dispose(); sceneRef.current = null; };
    // created once; data flows in through the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sceneRef.current?.setData(data); }, [data]);

  return (
    <View
      ref={hostRef}
      style={[{ width: p.width, height: p.height }, { backgroundImage: 'radial-gradient(ellipse at 50% 46%, #ffffff 0%, #f3f2ee 55%, #e6e4dd 100%)' } as any]}
    />
  );
}
