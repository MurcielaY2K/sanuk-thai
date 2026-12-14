import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useLifeStore } from '../store/lifeStore';
import { useProgressStore } from '../store/progressStore';
import { useSrsStore } from '../store/srsStore';
import {
  dayKey, allStats, questsForDay, streak as calcStreak, attrSummaries, overallScore, overallLevel, overallProgress, Ctx,
} from './life';

// Current local day, refreshed when the clock passes midnight or the tab
// regains focus, so a phone left open overnight doesn't show yesterday.
export function useToday(): string {
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    const tick = () => setToday(dayKey());
    const id = setInterval(tick, 30_000);
    const onVis = () => { if (typeof document !== 'undefined' && !document.hidden) tick(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return today;
}

// Everything the dashboard shows, derived from the life store plus the Thai
// stores. Recomputed on any change; the maths is cheap.
export function useLife() {
  const life = useLifeStore();
  const today = useToday();
  const thaiXpTotal = useProgressStore(s => s.xp);
  const progress = useSrsStore(s => s.progress);
  const masteredWords = useMemo(
    () => Object.values(progress).filter(p => p.reviews >= 3 && p.interval >= 7).length,
    [progress],
  );
  const ctx: Ctx = { today, masteredWords, thaiXpTotal };
  const stats = allStats(life, ctx);
  const quests = questsForDay(life, today);
  const attrs = attrSummaries(life, ctx, stats, quests);
  const totalXp = attrs.reduce((n, a) => n + a.xp, 0);
  return {
    life, ctx, today, stats, quests, attrs, streak: calcStreak(life, today), totalXp,
    level: overallLevel(totalXp), levelPct: overallProgress(totalXp), score: overallScore(attrs),
  };
}
