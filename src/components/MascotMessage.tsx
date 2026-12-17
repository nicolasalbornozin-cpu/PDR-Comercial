import { PropsWithChildren } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '@/theme';

const guide = require('../../assets/images/santa-clara.png');
const calendar = require('../../assets/images/santa-clara-calendar.png');

export function MascotMessage({ children, reminder = false, compact = false }: PropsWithChildren<{ reminder?: boolean; compact?: boolean }>) {
  return (
    <View style={[styles.row, reminder && styles.reverse]}>
      <Image accessible={false} resizeMode="contain" source={reminder ? calendar : guide} style={[styles.bird, compact && styles.small]} />
      <View style={[styles.bubble, reminder && styles.gold]}>
        <View style={[styles.tail, reminder && styles.tailRight]} />
        <Text style={[styles.copy, compact && styles.caption]}>{children}</Text>
      </View>
    </View>
  );
}

export function SalesReminder() {
  return <MascotMessage reminder>Recuerda ingresar tus ventas antes de 4 días para poder obtener tus carreras</MascotMessage>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  bird: { width: 94, height: 94, maxWidth: '32%' },
  small: { width: 60, height: 60 },
  bubble: { flex: 1, padding: 16, backgroundColor: colors.softGreen, borderRadius: 20 },
  gold: { backgroundColor: colors.goldSoft },
  tail: { position: 'absolute', left: -6, top: '48%', width: 14, height: 14, transform: [{ rotate: '45deg' }], backgroundColor: colors.softGreen },
  tailRight: { left: 'auto', right: -6, backgroundColor: colors.goldSoft },
  copy: { color: colors.primaryDark, fontFamily: typography.sans, fontWeight: '600', fontSize: 16, lineHeight: 23 },
  caption: { fontSize: 14, lineHeight: 20 },
});
