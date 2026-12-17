import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing, typography } from '@/theme';
import { subscribeNewsNotice, type NewsNotice } from '@/utils/newsNotice';
import { AppButton } from './Buttons';
import { MascotMessage } from './MascotMessage';
import { WebPushInvitation } from './WebPushInvitation';

const chileDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
});
const displayed = new Map<string, string>();

export function AppNotices({ accountId, offerWebPush }: { accountId: string; offerWebPush?: boolean }) {
  const [notice, setNotice] = useState<NewsNotice | null>(null);
  const [day, setDay] = useState('');
  const [checkedToday, setCheckedToday] = useState(false);
  useEffect(() => subscribeNewsNotice(setNotice), []);
  useEffect(() => {
    let active = true;
    const key = 'pdr.notice.day.' + accountId;
    async function checkDay() {
      const today = chileDay.format(new Date());
      if (AppState.currentState === 'background') return;
      if (displayed.get(key) === today) {
        setCheckedToday(true);
        return;
      }
      const previous = await AsyncStorage.getItem(key).catch(() => null);
      if (!active) return;
      if (previous !== today && displayed.get(key) !== today) setDay(today);
      setCheckedToday(true);
    }
    void checkDay();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void checkDay();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, [accountId]);

  function dismiss() {
    if (notice) setNotice(null);
    else setDay('');
  }

  function recordDisplay() {
    if (!day || notice) return;
    const key = 'pdr.notice.day.' + accountId;
    displayed.set(key, day);
    void AsyncStorage.setItem(key, day).catch(() => undefined);
  }

  if (!notice && !day) return offerWebPush && checkedToday ? <WebPushInvitation accountId={accountId} /> : null;
  return (
    <Modal key={notice ? 'news' : day} visible transparent animationType="fade" onRequestClose={dismiss} onShow={recordDisplay}>
      <ScrollView contentContainerStyle={styles.backdrop} keyboardShouldPersistTaps="handled">
        <View accessibilityViewIsModal style={styles.dialog}>
          {notice && <Text accessibilityRole="header" style={styles.title}>{notice.title}</Text>}
          <MascotMessage>{notice?.message ?? 'Recuerda que los valores son referenciales y no define tus premios'}</MascotMessage>
          <AppButton label="Entendido" onPress={dismiss} />
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flexGrow: 1, padding: spacing.lg, backgroundColor: 'rgba(7,30,21,0.62)', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 440, padding: spacing.xl, gap: spacing.lg, borderRadius: radii.xl, backgroundColor: colors.surface },
  title: { color: colors.primaryDark, fontFamily: typography.serif, fontSize: 22 },
});
