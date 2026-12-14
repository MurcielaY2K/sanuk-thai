import { useEffect } from 'react';
import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/colors';
import { initMonitoring } from '../lib/monitoring';
import { useProgressStore } from '../store/progressStore';
import { useSrsStore } from '../store/srsStore';
import { useUserStore } from '../store/userStore';
import { usePackStore } from '../store/packStore';
import { useLifeStore, startThaiXpTracking } from '../store/lifeStore';
import { useUiStore } from '../store/uiStore';
import { supabase } from '../lib/supabase';
import UpdateBanner from '../components/UpdateBanner';
import { track } from '../lib/analytics';
import { APP_NAME, APP_TAGLINE } from '../constants/app';

export default function RootLayout() {
  // Hydrate every store before ANY route renders. Routed screens
  // (/lesson, /session, /write, /read) can be deep-linked directly; if they
  // mounted against un-hydrated stores, their first write would persist the
  // default-state map and wipe the user's saved progress.
  const progressLoaded = useProgressStore(s => s.isLoaded);
  const srsLoading     = useSrsStore(s => s.isLoading);
  const userLoaded     = useUserStore(s => s.isLoaded);
  const packLoaded     = usePackStore(s => s.isLoaded);
  const lifeLoaded     = useLifeStore(s => s.isLoaded);
  const uiLoaded       = useUiStore(s => s.isLoaded);
  const hydrated = progressLoaded && !srsLoading && userLoaded && packLoaded && lifeLoaded && uiLoaded;

  useEffect(() => {
    initMonitoring();
    track('app_open');
    useProgressStore.getState().load();
    useSrsStore.getState().load();
    useUserStore.getState().load();
    // Must run before any screen renders: it consumes the ?unlock= param,
    // which would otherwise be stripped by other navigation first.
    usePackStore.getState().load();
    useLifeStore.getState().load();
    useUiStore.getState().load();
    // Mirror Thai lesson XP into the dashboard's per-day totals.
    return startThaiXpTracking(cb => {
      const fire = (st: { xp: number; isLoaded: boolean }) => cb(st.xp, st.isLoaded);
      fire(useProgressStore.getState());
      return useProgressStore.subscribe(fire);
    });
  }, []);

  // Track Supabase auth changes. A magic-link sign-in lands with tokens in
  // the URL and is parsed asynchronously AFTER the stores hydrate — without
  // this listener the app never learns it's signed in, so magic-link login
  // looked like it did nothing (and /delete-account showed "not signed in").
  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user.id ?? null;
      const cur = useUserStore.getState();
      if (uid && cur.authId !== uid) {
        useUserStore.setState({ authId: uid, isOnline: true } as any);
      } else if (!uid && cur.authId && event === 'SIGNED_OUT') {
        useUserStore.setState({ authId: null, isOnline: false } as any);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!hydrated) {
    return <View style={styles.root} />;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <Head><title>{`${APP_NAME} — ${APP_TAGLINE.toLowerCase()}`}</title></Head>
      <StatusBar style="light" backgroundColor={Colors.bg} />
      <Stack screenOptions={{ title: APP_NAME, headerShown: false }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="lesson" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="conversation" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="settings" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="dog" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="thai" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="session" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="write" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="read" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="privacy" options={{ animation: 'fade' }} />
        <Stack.Screen name="terms" options={{ animation: 'fade' }} />
        <Stack.Screen name="refunds" options={{ animation: 'fade' }} />
        <Stack.Screen name="delete-account" options={{ animation: 'fade' }} />
      </Stack>
      <UpdateBanner />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
});
