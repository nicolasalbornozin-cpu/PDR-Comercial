import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/AppHeader';
import { MascotMessage } from '@/components/MascotMessage';
import { ScreenContainer } from '@/components/ScreenContainer';
import { colors, shadows, typography } from '@/theme';

const rules = [
  { icon: 'checkmark-circle-outline', title: 'Ventas emitidas', copy: 'Todas las ventas deben estar emitidas.' },
  { icon: 'shield-checkmark-outline', title: 'Sauce de hasta 30 %', copy: 'La morosidad de tu cartera debe ser igual o inferior al 30 %.' },
  { icon: 'calendar-outline', title: 'Plazo de ingreso', copy: 'Desde que cantas una venta tienes hasta 4 días para ingresarla. Si el plazo incluye un fin de semana, tienes hasta 6 días. (este ítem solo aplica a carreras)' },
  { icon: 'refresh-outline', title: 'Actualización del avance', copy: 'El avance de Categorización y Senior se actualiza dos veces por semana en la app.' },
] as const;

export default function RulesScreen() {
  return (
    <ScreenContainer contentContainerStyle={styles.page}>
      <View style={styles.frame}>
        <AppHeader />
        <Text accessibilityRole="header" style={styles.title}>Normas y requisitos</Text>
        <View style={styles.paymentCalendar}>
          <Image
            source={require('../../assets/images/calendario-pagos.jpg')}
            style={styles.calendarImage}
            resizeMode="contain"
            accessible
            accessibilityLabel="Calendario de pagos. Primera semana: pago de carreras. Segunda semana: sin pagos, para ingresar y emitir ventas. Tercera semana: pago de carreras. Última semana: pago de Categorización y Senior."
          />
        </View>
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
  paymentCalendar: { width: '100%', aspectRatio: 2 / 3, borderRadius: 24, overflow: 'hidden' },
  calendarImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
