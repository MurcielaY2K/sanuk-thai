import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useLifeStore } from '../store/lifeStore';
import { useProgressStore } from '../store/progressStore';
import { useSrsStore } from '../store/srsStore';
import {
  dayKey, computeStats, questsForDay, streak as calcStreak, domainXp, overallLevel, overallProgress,
  overallScore, Ctx,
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
  const stats = computeStats(life, ctx);
  const quests = questsForDay(life, today);
  const streak = calcStreak(life, today);
  const xp = domainXp(life, ctx);
  const totalXp = xp.language + xp.health + xp.money + xp.dogs;
  return {
    life, ctx, today, stats, quests, streak, xp, totalXp,
    level: overallLevel(totalXp), levelPct: overallProgress(totalXp), score: overallScore(stats),
  };
}
