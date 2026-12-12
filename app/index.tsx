import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { useSrsStore } from '../store/srsStore';
import { useProgressStore } from '../store/progressStore';
import { useUserStore } from '../store/userStore';
import { Colors } from '../constants/colors';
import BottomTabBar, { TabId } from '../components/BottomTabBar';
import HomeTab from '../components/tabs/HomeTab';
import ThaiTab from '../components/tabs/ThaiTab';
import HealthTab from '../components/tabs/HealthTab';
import MoneyTab from '../components/tabs/MoneyTab';
import DogsTab from '../components/tabs/DogsTab';
import RewardToast from '../components/RewardToast';
import { initProgressSync, restoreProfileFromCloud, pullAndMerge } from '../lib/progressSync';

export default function HomeScreen() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  // Stores are hydrated once by the root layout (app/_layout.tsx) before any
  // route renders; this screen only consumes them.
  const { getStats, streak } = useSrsStore();
  const { isLoaded: progressLoaded, xp } = useProgressStore();
  const { isLoaded: userLoaded, checkRewards, syncScore, newRewards, clearNewRewards, profileId } = useUserStore();

  // Cloud sync: once local state is hydrated and we have a session, restore
  // the profile (new device after magic-link sign-in), reconcile progress
  // with the cloud snapshot, then start the debounced auto-push.
  const authId = useUserStore(s => s.authId);
  const srsLoading = useSrsStore(s => s.isLoading);
  useEffect(() => {
    if (!progressLoaded || !userLoaded || srsLoading || !authId) return;
    (async () => {
      await restoreProfileFromCloud().catch(() => {});
      await pullAndMerge().catch(() => {});
      initProgressSync();
    })();
  }, [progressLoaded, userLoaded, srsLoading, authId]);

  // Check and unlock rewards whenever XP or streak changes
  useEffect(() => {
    if (!progressLoaded || !userLoaded) return;
    const stats = getStats();
    const rewardStats = {
      xp,
      streak,
      wordsMastered: stats.mastered,
      lessonsCompleted: Object.values(useProgressStore.getState().lessonProgress).filter(s => s === 'complete').length,
    };
    checkRewards(rewardStats);

    // Sync score to Supabase whenever progress changes
    if (profileId) syncScore(rewardStats);
  }, [xp, streak, progressLoaded, userLoaded]);

  return (
    <View style={styles.root}>
      <View style={styles.content}>
        {activeTab === 'home'   && <HomeTab onGo={setActiveTab} />}
        {activeTab === 'thai'   && <ThaiTab />}
        {activeTab === 'health' && <HealthTab />}
        {activeTab === 'money'  && <MoneyTab />}
        {activeTab === 'dogs'   && <DogsTab />}
      </View>
      <BottomTabBar active={activeTab} onPress={setActiveTab} />

      {newRewards.length > 0 && (
        <RewardToast rewardIds={newRewards} onDone={clearNewRewards} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  content: { flex: 1 },
});
