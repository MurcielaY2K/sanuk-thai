import React from 'react';
import { View, StyleSheet, SafeAreaView } from 'react-native';
import { router } from 'expo-router';
import ProfileTab from '../components/tabs/ProfileTab';
import { Btn } from '../components/life/ui';
import { Colors } from '../constants/colors';

// The original Thai learner profile / cloud-sync screen, kept reachable from
// Settings now that the home screen is the personal dashboard.
export default function AccountScreen() {
  return (
    <SafeAreaView style={s.safe}>
      <View style={s.bar}>
        <Btn small ghost label="‹ BACK" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <ProfileTab />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  bar: { paddingHorizontal: 16, paddingTop: 10, alignItems: 'flex-start' },
});
