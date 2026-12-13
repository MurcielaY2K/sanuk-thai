import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, Btn } from '../components/life/ui';
import DocManager, { ME_KINDS } from '../components/life/DocManager';
import { useLife } from '../lib/useLife';
import { docNotices } from '../lib/life';
import { Colors } from '../constants/colors';
import { Fonts } from '../constants/typography';

// "Me": passport and other papers you may need to have to hand.
export default function DocumentsScreen() {
  const { life, today } = useLife();
  const mine = docNotices(life, today).filter(n => n.owner === 'me');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen title="My documents" emoji="🛂" subtitle="Passport, visa, licence — kept on this device only" right={<Btn small ghost label="‹ BACK" onPress={back} />}>
      {mine.length > 0 && (
        <Card color={Colors.wrongBg} style={{ borderColor: Colors.wrong }}>
          {mine.map(n => <Text key={n.id} style={s.alert}>{n.level === 'expired' ? '⛔' : '⚠️'}  {n.text}</Text>)}
        </Card>
      )}
      <Card>
        <Text style={s.p}>
          Pictures are stored only in this browser, never uploaded, and stay blurred until you reveal them. Anyone who can open
          this app on an unlocked device can reveal them, so keep the device locked. Download a backup from Settings to keep a safe copy.
        </Text>
      </Card>
      <View>
        <DocManager owner="me" kinds={ME_KINDS} sensitive emptyText="Nothing here yet. Add your passport: its number, expiry date and a picture of the photo page." />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  alert: { color: Colors.text, fontSize: 14, fontFamily: Fonts.body, fontWeight: '700' },
  p: { color: Colors.textDim, fontSize: 13, fontFamily: Fonts.body, lineHeight: 19 },
});
