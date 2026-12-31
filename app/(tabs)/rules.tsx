import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/AppHeader';
import { MascotMessage } from '@/components/MascotMessage';
import { ScreenContainer } from '@/components/ScreenContainer';
import { colors, shadows, typography } from '@/theme';

const calendarImage = require('../../assets/images/calendario-pagos.jpg');

const rules = [
  { icon: 'checkmark-circle-outline', title: 'Ventas emitidas', copy: 'Todas las ventas deben estar emitidas.' },
  { icon: 'shield-checkmark-outline', title: 'Sauce de hasta 30 %', copy: 'La morosidad de tu cartera debe ser igual o inferior al 30 %.' },
  { icon: 'calendar-outline', title: 'Plazo de ingreso', copy: 'Desde que cantas una venta tienes hasta 4 días para ingresarla. Si el plazo incluye un fin de semana, tienes hasta 6 días. (este ítem solo aplica a carreras)' },
  { icon: 'refresh-outline', title: 'Actualización del avance', copy: 'El avance de Categorización y Senior se actualiza dos veces por semana en la app.' },
] as const;

export default function RulesScreen() {
  const [calendarOpen, setCalendarOpen] = useState(false);

  return (
    <ScreenContainer contentContainerStyle={styles.page}>
      <View style={styles.frame}>
        <AppHeader />
        <Text accessibilityRole="header" style={styles.title}>Normas y requisitos</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ampliar calendario de pagos"
          onPress={() => setCalendarOpen(true)}
          style={styles.paymentCalendar}
        >
          <View style={styles.calendarPreview}>
            <Image source={calendarImage} style={styles.calendarImage} resizeMode="contain" accessible={false} />
          </View>
          <View style={styles.content}>
            <Text style={styles.heading}>Calendario de pagos</Text>
            <Text style={styles.calendarAction}>Ver en grande</Text>
          </View>
          <Ionicons name="expand-outline" size={22} color={colors.primary} />
        </Pressable>
        <Text style={styles.intro}>Consulta los requisitos para recibir los premios de carreras, categorizaciones y Senior.</Text>
        <View style={styles.card}>
          {rules.map(({ icon, title, copy }, index) => (
            <View key={title} style={[styles.row, index > 0 && styles.border]}>
              <View style={styles.icon}><Ionicons name={icon} size={23} color={colors.primary} /></View>
              <View style={styles.content}>
                <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
                <Text style={styles.text}>{copy}</Text>
              </View>
            </View>
          ))}
        </View>
        <MascotMessage>¿Tienes dudas o hay diferencias en tu premio? Habla con tu coordinador para que gestione el pago o averigüe por qué no se realizó.</MascotMessage>
      </View>
      <Modal animationType="fade" visible={calendarOpen} onRequestClose={() => setCalendarOpen(false)}>
        <SafeAreaView style={styles.calendarModal}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar calendario de pagos"
            onPress={() => setCalendarOpen(false)}
            style={styles.closeCalendar}
          >
            <Ionicons name="close" size={26} color={colors.surface} />
          </Pressable>
          <View style={styles.calendarFull}>
            <Image
              source={calendarImage}
              style={styles.calendarImage}
              resizeMode="contain"
              accessible
              accessibilityLabel="Calendario de pagos. Primera semana: pago de carreras. Segunda semana: sin pagos, para ingresar y emitir ventas. Tercera semana: pago de carreras. Última semana: pago de Categorización y Senior."
            />
          </View>
        </SafeAreaView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingBottom: 38 },
  frame: { width: '100%', maxWidth: 640, paddingHorizontal: 20, paddingTop: 6, gap: 16 },
  title: { color: colors.primaryDark, fontFamily: typography.serif, fontSize: 31, fontWeight: '600', marginTop: 8 },
  intro: { fontSize: 16, lineHeight: 24, color: colors.textMuted },
  card: { ...shadows.card, backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 19 },
  border: { borderTopWidth: 1, borderColor: colors.border },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.goldSoft },
  content: { flex: 1, gap: 5 },
  heading: { color: colors.primaryDark, fontSize: 17, fontWeight: '700' },
  text: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  paymentCalendar: { ...shadows.card, alignItems: 'center', flexDirection: 'row', gap: 14, borderRadius: 24, backgroundColor: colors.surface, padding: 12, paddingRight: 18 },
  calendarPreview: { width: 72, aspectRatio: 2 / 3, borderRadius: 9, overflow: 'hidden' },
  calendarAction: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  calendarImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  calendarModal: { flex: 1, alignItems: 'center', backgroundColor: colors.primaryDark, paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
  closeCalendar: { alignSelf: 'flex-end', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  calendarFull: { flex: 1, width: '100%', maxWidth: 640 },
});
