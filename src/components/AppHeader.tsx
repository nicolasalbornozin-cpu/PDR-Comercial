import { displayPersonName } from '@/utils/personName';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { BrandLogo } from '@/components/BrandLogo';
import { IconButton } from '@/components/Buttons';
import { UserAvatar } from '@/components/UserAvatar';
import { currentUser } from '@/data/mockData';
import { useAuth } from '@/hooks/useAuth';
import { notificationService } from '@/services/notificationService';

export function AppHeader() {
  const router = useRouter();
  const { isPreviewing, user, authMode } = useAuth();
  const [unreadFor, setUnreadFor] = useState<string>();
  const accountId = user && !isPreviewing && authMode === 'supabase' ? user.id : undefined;
  useFocusEffect(useCallback(() => {
    if (!accountId) return;
    let active = true;
    const update = () => {
      if (AppState.currentState !== 'active') return;
      void notificationService.hasUnread().then(unread => {
        if (active) setUnreadFor(unread ? accountId : undefined);
      }).catch(() => {});
    };
    update();
    const timer = setInterval(update, 30000);
    const foreground = AppState.addEventListener('change', update);
    return () => { active = false; clearInterval(timer); foreground.remove(); };
  }, [accountId]));
  return (
    <View style={styles.container}>
      <BrandLogo compact />
      <View style={styles.actions}>
        {accountId ? <IconButton badge={unreadFor === accountId} icon="notifications-outline" label="Abrir notificaciones" onPress={() => router.push('/notifications')} /> : null}
        <Pressable accessibilityLabel="Abrir perfil" onPress={() => router.push('/(tabs)/profile')}>
          <UserAvatar name={displayPersonName(user ?? currentUser)} size={42} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  actions: { alignItems: 'center', flexDirection: 'row', gap: 2 },
});
