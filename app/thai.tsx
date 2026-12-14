import React from 'react';
import { View, StyleSheet, SafeAreaView } from 'react-native';
import { router } from 'expo-router';
import ThaiTab from '../components/tabs/ThaiTab';
import { Btn } from '../components/life/ui';
import { Colors } from '../constants/colors';

// The Thai lessons themselves (path, practice, words). Reached from the
// "Thai study" section of whichever attribute it currently lives in.
export default function ThaiScreen() {
  return (
    <SafeAreaView style={s.safe}>
      <View style={s.bar}>
        <Btn small ghost label="‹ BACK" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <ThaiTab />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  bar: { paddingHorizontal: 16, paddingTop: 10, alignItems: 'flex-start' },
});
