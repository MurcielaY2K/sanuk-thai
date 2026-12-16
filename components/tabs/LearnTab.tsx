import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Dimensions, Animated, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { WORLDS, ALL_LESSONS, PRIVATE_WORLDS, PRIVATE_LESSONS, Lesson, World } from '../../data/worlds';
import { useProgressStore, LessonState, effectiveLessonState } from '../../store/progressStore';
import { usePackStore } from '../../store/packStore';
import { Colors } from '../../constants/colors';
import { Fonts } from '../../constants/typography';
import HeartsBar from '../HeartsBar';
import XPBar from '../XPBar';
import PremiumModal from '../PremiumModal';
import PixelEmoji from '../PixelEmoji';
import PixelSprite from '../PixelSprite';
import SpiritHero from '../SpiritHero';
import { SPRITES, type SpriteName } from '../../data/sprites';
import { Conversation, conversationsForWorld, conversationKey } from '../../data/conversations';
import { conversationState, lessonsUntilUnlock, xpToUnlock, ConversationState } from '../../lib/conversations';

// Each world gets a pixel-art guardian in its header.
const WORLD_SPRITE: Record<string, SpriteName> = {
  w1: 'naga',
  w2: 'lotus',
  w3: 'chedi',
  w4: 'garuda',
  w5: 'hanuman',
};

const SCREEN_W = Dimensions.get('window').width;
const NODE_SIZE = 64;

const ZIGZAG = [0.08, 0.32, 0.56, 0.32];

interface NodeItem {
  type: 'lesson';
  lesson: Lesson;
  world: World;
  zigIdx: number;
}
interface HeaderItem {
  type: 'header';
  world: World;
}
type ListItem = NodeItem | HeaderItem;

function buildList(worlds: World[]): ListItem[] {
  const items: ListItem[] = [];
  let zigIdx = 0;
  for (const world of worlds) {
    items.push({ type: 'header', world });
    for (const lesson of world.lessons) {
      items.push({ type: 'lesson', lesson, world, zigIdx: zigIdx % ZIGZAG.length });
      if (lesson.type !== 'checkpoint') zigIdx++;
    }
  }
  return items;
}

const LIST_ITEMS = buildList(WORLDS);
// Private-pack path, appended after the public one only on devices that have
// unlocked it (constants/privatePacks.ts).
const PRIVATE_LIST_ITEMS = buildList(PRIVATE_WORLDS);

function getEffectiveState(
  lesson: Lesson,
  world: World,
  lessonProgress: Record<string, LessonState>,
  isPremium: boolean,
): LessonState {
  const eff = effectiveLessonState(lessonProgress[lesson.id], world.isPremium, isPremium);
  if (eff) return eff;
  if (world.isPremium && !isPremium) return 'premium-locked';
  return 'locked';
}

function LessonNode({
  lesson, world, zigIdx, state, stars, onPress, onMeasureY,
}: {
  lesson: Lesson; world: World; zigIdx: number;
  state: LessonState; stars: number; onPress: () => void;
  onMeasureY?: (y: number) => void;
}) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (state !== 'available') return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [state]);

  const left = ZIGZAG[zigIdx] * SCREEN_W;
  const isComplete = state === 'complete';
  const isAvailable = state === 'available';
  const isLocked = state === 'locked' || state === 'premium-locked';
  const isPremLocked = state === 'premium-locked';
  const isCheckpoint = lesson.type === 'checkpoint';

  const bg = isComplete ? Colors.realmGrove : isAvailable ? Colors.ember : Colors.card;
  const borderColor = isComplete || isAvailable ? Colors.borderStrong : Colors.border;

  return (
    <View
      style={[styles.nodeRow, { height: NODE_SIZE + (isCheckpoint ? 72 : 58) }]}
      onLayout={onMeasureY ? e => onMeasureY(e.nativeEvent.layout.y) : undefined}
    >
      <View style={[styles.connLine, { borderColor: Colors.borderGlow }]} />

      <Animated.View style={[
        { transform: [{ scale: isAvailable ? pulse : 1 }] },
        { position: 'absolute', left, top: 8, alignItems: 'center' },
      ]}>
        {/* The whole stack (icon + label + START) is one tap target, so the
            visible START button actually starts the lesson. */}
        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel={`${isCheckpoint ? 'Checkpoint' : 'Lesson'}: ${lesson.title}. ${
            isComplete ? `Completed, ${stars} of 3 stars` :
            isAvailable ? 'Ready to start' :
            isPremLocked ? 'Premium — tap to unlock' : 'Locked'}`}
          accessibilityState={{ disabled: isLocked && !isPremLocked }}
          aria-disabled={isLocked && !isPremLocked}
          style={{ alignItems: 'center' }}
          onPress={onPress}
          activeOpacity={0.8}
          disabled={isLocked && !isPremLocked}
        >
          <View style={[
            styles.node,
            isCheckpoint && styles.nodeCheckpoint,
            {
              backgroundColor: bg,
              borderColor,
              opacity: isLocked && !isPremLocked ? 0.35 : 1,
            },
            Platform.OS === 'web' && (isAvailable || isComplete) ? {
              boxShadow: `0 4px 0 0 ${Colors.borderStrong}`,
            } as any : {},
          ]}>
            {isComplete ? (
              <Text style={styles.nodeCheckMark}>✓</Text>
            ) : isPremLocked ? (
              <PixelEmoji emoji="👑" size={30} />
            ) : (
              <PixelEmoji emoji={lesson.icon} size={30} />
            )}
          </View>
          <Text style={[
            styles.nodeLabel,
            { color: isAvailable || isComplete ? Colors.text : Colors.textMuted },
            { fontFamily: Fonts.body },
          ]} numberOfLines={1}>
            {lesson.title}
          </Text>
          {isAvailable && (
            <View style={styles.startBubble}>
              <Text style={styles.startText}>START</Text>
            </View>
          )}
          {isComplete && stars > 0 && (
            <Text style={styles.nodeStars}>{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</Text>
          )}
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

// A real-life dialogue attached to a world: sits under the world header and
// opens once a few of that world's lessons are done.
function ConversationCard({ conv, state, stars, toGo, xpNeed, xpHave, onPress }: {
  conv: Conversation; state: ConversationState; stars: number; toGo: number; xpNeed: number; xpHave: number; onPress: () => void;
}) {
  const locked = state === 'locked';
  const premLocked = state === 'premium-locked';
  const done = state === 'complete';
  const status = done ? `Completed, ${stars} of 3 stars`
    : state === 'available' ? 'Ready to start'
    : premLocked ? 'Premium — tap to unlock'
    : `Locked — finish ${toGo} more lesson${toGo === 1 ? '' : 's'} in this world, or reach ${xpNeed} XP (you have ${xpHave})`;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Conversation: ${conv.title}. ${status}`}
      accessibilityState={{ disabled: locked }}
      aria-disabled={locked}
      style={[
        styles.convCard,
        done && { backgroundColor: Colors.realmGrove },
        (locked || premLocked) && styles.convCardLocked,
        Platform.OS === 'web' && !locked && !premLocked ? { boxShadow: `0 3px 0 0 ${Colors.borderStrong}` } as any : {},
      ]}
      onPress={onPress}
      disabled={locked}
      activeOpacity={0.8}
    >
      <View style={[styles.convIcon, (locked || premLocked) && { opacity: 0.45 }]}>
        <PixelEmoji emoji={premLocked ? '👑' : conv.icon} size={26} />
      </View>
      <View style={styles.convBody}>
        <Text style={styles.convKicker}>💬 REAL CONVERSATION</Text>
        <Text style={[styles.convTitle, locked && { color: Colors.textMuted }]} numberOfLines={1}>{conv.title}</Text>
        <Text style={styles.convSub} numberOfLines={1}>
          {done ? '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ·  tap to replay'
            : state === 'available' ? `Talk with ${conv.npc}`
            : premLocked ? 'Premium'
            : `Finish ${toGo} more lesson${toGo === 1 ? '' : 's'} or reach ${xpNeed} XP`}
        </Text>
      </View>
      {state === 'available' && (
        <View style={styles.convStart}><Text style={styles.startText}>START</Text></View>
      )}
      {done && <Text style={styles.convCheck}>✓</Text>}
      {locked && <Text style={styles.convLock}>🔒</Text>}
    </TouchableOpacity>
  );
}

function WorldHeader({ world, done, stars }: { world: World; done: number; stars: number }) {
  const spriteName = WORLD_SPRITE[world.id];
  const sprite = spriteName ? SPRITES[spriteName] : null;
  const total = world.lessons.length;
  return (
    <View style={[
      styles.worldHeader,
      { backgroundColor: world.realmTint },
      Platform.OS === 'web' ? {
        boxShadow: `0 4px 0 0 ${Colors.borderStrong}`,
      } as any : {},
    ]}>
      <View style={styles.worldTop}>
        <View style={styles.worldEmoji}>
          {sprite
            ? <PixelSprite sprite={sprite} size={36} />
            : <Text style={styles.worldEmojiText}>{world.emoji}</Text>}
        </View>
        {world.isPremium && (
          <View style={styles.premiumBadge}>
            <Text style={styles.premiumBadgeText}>👑 PREMIUM</Text>
          </View>
        )}
      </View>
      <Text style={styles.worldTitle}>{world.title}</Text>
      <Text style={styles.worldSub}>{world.subtitle}</Text>
      <View style={styles.worldMeta}>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>📚 {total} lessons</Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>✓ {done}/{total} done</Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>★ {stars}/{total * 3}</Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>{'🌶️'.repeat(world.tier)}</Text>
        </View>
      </View>
    </View>
  );
}

export default function LearnTab() {
  const { lessonProgress, lessonStars, isPremium, load, isLoaded, seedProgress, openLesson, xp, level, dailyXp, dailyGoal } = useProgressStore();
  const packLoaded = usePackStore(s => s.isLoaded);
  const showReno = usePackStore(s => s.isVisible('renovation'));
  const [premiumVisible, setPremiumVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const didAutoScroll = useRef(false);
  const nodeY = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!isLoaded) load();
  }, []);

  useEffect(() => {
    if (isLoaded) seedProgress(ALL_LESSONS[0].id);
  }, [isLoaded]);

  // The private pack runs its own chain, so its first lesson has to be opened
  // independently of the main path's seed.
  useEffect(() => {
    if (isLoaded && packLoaded && showReno) openLesson(PRIVATE_LESSONS[0].id);
  }, [isLoaded, packLoaded, showReno]);

  // The "current" lesson is the next one to do: the first still-available
  // node. If nothing is available but some lessons are done, target the last
  // completed one (they've finished the path). For a brand-new user with no
  // progress yet, target nothing — the first lesson is already at the top.
  const currentLessonId = useMemo(() => {
    if (!isLoaded) return null;
    let lastComplete: string | null = null;
    for (const item of LIST_ITEMS) {
      if (item.type !== 'lesson') continue;
      const st = getEffectiveState(item.lesson, item.world, lessonProgress, isPremium);
      if (st === 'available') return item.lesson.id;
      if (st === 'complete') lastComplete = item.lesson.id;
    }
    return lastComplete;
  }, [isLoaded, lessonProgress, isPremium]);

  // Record every node's scroll offset as it lays out (positions stream in via
  // onLayout, sometimes before the progress data has loaded).
  const measureNode = (id: string, y: number) => { nodeY.current[id] = y; };

  // One-time jump to the current lesson so returning users don't have to
  // scroll past everything they've finished. Once we know the target lesson,
  // poll a few animation frames for its measured position (layout can lag the
  // effect), then scroll there and stop.
  useEffect(() => {
    if (didAutoScroll.current || !isLoaded || !currentLessonId) return;
    let raf = 0;
    let tries = 0;
    const attempt = () => {
      if (didAutoScroll.current) return;
      const y = nodeY.current[currentLessonId];
      if (y == null) {
        if (tries++ < 40) { raf = requestAnimationFrame(attempt); }
        return;
      }
      didAutoScroll.current = true;
      const target = Math.max(0, y - 140); // leave a little context above
      if (target >= 40) scrollRef.current?.scrollTo({ y: target, animated: false });
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [isLoaded, currentLessonId]);

  const handleNodePress = (lesson: Lesson, world: World, state: LessonState) => {
    if (state === 'premium-locked' || (world.isPremium && !isPremium && state !== 'complete' && state !== 'available')) {
      setPremiumVisible(true);
      return;
    }
    if (state === 'available' || state === 'complete') {
      router.push(`/lesson?lessonId=${lesson.id}`);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <Text style={styles.topTitle}>ภาษาไทย</Text>
          <Text style={styles.topSub}>THAI STUDY</Text>
        </View>
        <HeartsBar />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* One hero card: XP stats overlaid on the Spirit Realm scene with
            the daily bar docked to its base — same card language as the
            world headers below, so the top reads as part of the path. */}
        <View style={[
          styles.heroCard,
          Platform.OS === 'web' ? { boxShadow: `0 4px 0 0 ${Colors.borderStrong}` } as any : {},
        ]}>
          <View style={styles.heroScene}>
            <SpiritHero width={SCREEN_W - 36} align="right" />
            <View style={styles.heroOverlay} pointerEvents="none">
              <Text style={styles.heroLabel}>TOTAL XP</Text>
              <Text style={styles.heroValue}>{xp.toLocaleString()}</Text>
              <View style={styles.heroMeta}>
                <View style={styles.heroChip}>
                  <Text style={styles.heroChipText}>LV {level}</Text>
                </View>
                <View style={[styles.heroChip, { backgroundColor: Colors.realmGrove }]}>
                  <Text style={styles.heroChipText}>⚡ {dailyXp.earned}/{dailyGoal} today</Text>
                </View>
              </View>
            </View>
          </View>
          <View style={styles.heroXpRow}>
            <XPBar />
          </View>
        </View>
        {(showReno ? [...LIST_ITEMS, ...PRIVATE_LIST_ITEMS] : LIST_ITEMS).map((item, idx) => {
          if (item.type === 'header') {
            const done = item.world.lessons.filter(l => lessonProgress[l.id] === 'complete').length;
            const starSum = item.world.lessons.reduce((acc, l) => acc + (lessonStars[l.id] ?? 0), 0);
            const convs = conversationsForWorld(item.world.id);
            return (
              <React.Fragment key={`h-${item.world.id}`}>
                <WorldHeader world={item.world} done={done} stars={starSum} />
                {convs.map(conv => {
                  const cs = conversationState(conv, lessonProgress, isPremium, xp);
                  return (
                    <ConversationCard
                      key={conv.id}
                      conv={conv}
                      state={cs}
                      stars={lessonStars[conversationKey(conv.id)] ?? 0}
                      toGo={lessonsUntilUnlock(conv, lessonProgress)}
                      xpNeed={xpToUnlock(conv)}
                      xpHave={xp}
                      onPress={() => {
                        if (cs === 'premium-locked') setPremiumVisible(true);
                        else if (cs !== 'locked') router.push(`/conversation?id=${conv.id}`);
                      }}
                    />
                  );
                })}
              </React.Fragment>
            );
          }
          const { lesson, world, zigIdx } = item;
          const state = getEffectiveState(lesson, world, lessonProgress, isPremium);
          return (
            <LessonNode
              key={lesson.id}
              lesson={lesson}
              world={world}
              zigIdx={zigIdx}
              state={state}
              stars={lessonStars[lesson.id] ?? 0}
              onPress={() => handleNodePress(lesson, world, state)}
              onMeasureY={y => measureNode(lesson.id, y)}
            />
          );
        })}
        <View style={{ height: 40 }} />
      </ScrollView>

      <PremiumModal visible={premiumVisible} onClose={() => setPremiumVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  topLeft: { gap: 2 },
  topTitle: {
    color: Colors.text,
    fontSize: 24,
    fontFamily: Fonts.body,
    fontWeight: '700',
  },
  topSub: {
    color: Colors.textDim,
    fontSize: 9,
    fontFamily: Fonts.hud,
    letterSpacing: 3,
  },

  heroCard: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 4,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
    backgroundColor: Colors.card,
  },
  heroScene: { position: 'relative' },
  heroOverlay: { position: 'absolute', top: 14, left: 16 },
  heroXpRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.card,
    borderTopWidth: 2,
    borderTopColor: Colors.borderStrong,
  },
  heroLabel: {
    color: Colors.textDim, fontSize: 10,
    fontFamily: Fonts.hud, letterSpacing: 2,
  },
  heroValue: {
    color: Colors.text, fontSize: 40, lineHeight: 44,
    fontFamily: Fonts.hud,
  },
  heroMeta: { flexDirection: 'row', gap: 8, marginTop: 6 },
  heroChip: {
    backgroundColor: Colors.realmMarket,
    borderRadius: 999,
    borderWidth: 1.5, borderColor: Colors.borderStrong,
    paddingHorizontal: 12, paddingVertical: 4,
  },
  heroChipText: { color: Colors.text, fontSize: 10, fontFamily: Fonts.hud },

  scroll: { flex: 1 },
  scrollContent: { paddingTop: 0, paddingBottom: 24 },

  worldHeader: {
    marginHorizontal: 16,
    marginTop: 22,
    marginBottom: 10,
    padding: 18,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    gap: 4,
  },
  worldTop: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 6,
  },
  worldEmoji: {
    width: 52, height: 52, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderWidth: 2, borderColor: Colors.borderStrong,
  },
  worldEmojiText: { fontSize: 26 },
  worldTitle: {
    color: Colors.text, fontSize: 20,
    fontFamily: Fonts.display, fontWeight: '700',
  },
  worldSub: { color: 'rgba(23,21,15,0.68)', fontSize: 13, fontFamily: Fonts.body },
  worldMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  metaChip: {
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 999,
    borderWidth: 1.5, borderColor: Colors.borderStrong,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  metaChipText: { color: Colors.text, fontSize: 10, fontFamily: Fonts.hud },
  premiumBadge: {
    backgroundColor: Colors.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  premiumBadgeText: {
    color: '#f5d43e',
    fontSize: 9,
    fontFamily: Fonts.hud,
    letterSpacing: 0.5,
  },

  convCard: {
    marginHorizontal: 16, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, paddingHorizontal: 12,
    borderRadius: 14, borderWidth: 2, borderColor: Colors.borderStrong,
    backgroundColor: Colors.card,
  },
  convCardLocked: { borderColor: Colors.border, backgroundColor: Colors.bgInset },
  convIcon: {
    width: 44, height: 44, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.bg, borderWidth: 2, borderColor: Colors.borderStrong,
  },
  convBody: { flex: 1, gap: 1 },
  convKicker: { color: Colors.textDim, fontSize: 8, fontFamily: Fonts.hud, letterSpacing: 1.5 },
  convTitle: { color: Colors.text, fontSize: 15, fontFamily: Fonts.body, fontWeight: '700' },
  convSub: { color: Colors.textDim, fontSize: 12, fontFamily: Fonts.body },
  convStart: {
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    backgroundColor: Colors.borderStrong,
  },
  convCheck: { color: Colors.text, fontSize: 20, fontWeight: '800' },
  convLock: { fontSize: 14, opacity: 0.6 },

  nodeRow: { position: 'relative', width: '100%' },
  connLine: {
    position: 'absolute',
    left: '50%',
    top: 0, bottom: 0,
    width: 0,
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.2,
  },
  node: {
    width: NODE_SIZE, height: NODE_SIZE, borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  nodeCheckpoint: {
    width: NODE_SIZE + 12,
    height: NODE_SIZE + 12,
    borderRadius: 6,
  },
  glowRing: {
    position: 'absolute',
    width: NODE_SIZE + 16, height: NODE_SIZE + 16,
    borderRadius: 6,
    borderWidth: 2,
    opacity: 0.4,
    top: -8, left: -8,
  },
  nodeIcon: { fontSize: 26 },
  nodeCheckMark: { color: Colors.text, fontSize: 28, fontWeight: '800' },
  nodeLabel: {
    marginTop: 6, fontSize: 11,
    textAlign: 'center', width: NODE_SIZE + 30,
    marginLeft: -15,
  },
  startBubble: {
    marginTop: 4, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 3,
    alignSelf: 'center',
    backgroundColor: Colors.borderStrong,
  },
  startText: {
    color: '#ffffff', fontSize: 9,
    fontFamily: Fonts.hud,
    letterSpacing: 1,
  },
  nodeStars: {
    marginTop: 2, fontSize: 11, color: Colors.gold,
    textAlign: 'center', width: NODE_SIZE + 30, marginLeft: -15,
    letterSpacing: 1,
  },
});
