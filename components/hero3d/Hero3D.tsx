import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import StatusRing from '../StatusRing';
import { HeroScene, HeroData, HeroStat, webglAvailable } from './HeroScene';

interface Props {
  width: number;
  height: number;
  nodes: HeroStat[];
  quests: { done: boolean; color: string }[];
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
        nodes={p.nodes}
        score={p.score}
        onPortrait={p.onPortrait}
        onNode={(id) => (id === p.selectedId ? p.onOpen(id) : p.onSelect(id))}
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
    stats: p.nodes,
    portrait: p.portrait,
    quests: p.quests,
    level: p.level, levelPct: p.levelPct, score: p.score, selectedId: p.selectedId,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [JSON.stringify([p.nodes, p.quests, p.portrait ? p.portrait.length + p.portrait.slice(-24) : null, p.level, p.levelPct, p.score, p.selectedId])]);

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
