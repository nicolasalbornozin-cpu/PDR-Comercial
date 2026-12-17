import { AppNotices } from '@/components/AppNotices';
import { Redirect, Stack, useGlobalSearchParams, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { BrandLogo } from '@/components/BrandLogo';
import { PreviewModeBanner } from '@/components/PreviewModeBanner';
import { UpdateController } from '@/components/UpdateController';
import { AuthProvider } from '@/context/AuthContext';
import { useAppActivity } from '@/hooks/useAppActivity';
import { useAuth } from '@/hooks/useAuth';
import { listenForNotificationTaps } from '@/services/deviceNotifications';
import { colors } from '@/theme';
import { hasPilotRestrictions, landingTab } from '@/utils/pilotNavigation';

function RootNavigator() {
  const { authenticatedUser, authMode, isLoading, isPreviewing, user } = useAuth();
  useAppActivity(!isLoading && authMode === 'supabase' ? authenticatedUser?.id : undefined);
  const router = useRouter();
  const segments: readonly string[] = useSegments();
  const { aviso } = useGlobalSearchParams<{ aviso?: string }>();
  const openNoticeAfterLogin = useRef(false);
  const noticeAccount = !isLoading && !isPreviewing && authMode === 'supabase' ? authenticatedUser?.id : undefined;

  useEffect(() => {
    if (!noticeAccount) return;
    return listenForNotificationTaps(() => router.push('/notifications'));
  }, [noticeAccount, router]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      document.title = 'PDR Comercial';
      if (new URLSearchParams(window.location.search).get('aviso') === '1') openNoticeAfterLogin.current = true;
    }
    if (aviso === '1') openNoticeAfterLogin.current = true;
  }, [aviso]);

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (noticeAccount && openNoticeAfterLogin.current) {
      if (segments[0] === 'notifications') openNoticeAfterLogin.current = false;
      else { router.replace('/notifications'); return; }
    }
    if (!user && !inAuthGroup && segments[0] !== 'conditions' && segments[0] !== 'descargar') router.replace('/(auth)/login');
    if (user && inAuthGroup) router.replace(landingTab(user, isPreviewing));
  }, [aviso, isLoading, isPreviewing, noticeAccount, router, segments, user]);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <BrandLogo />
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  const newsOnlyAllowed = segments[0] === 'conditions' || segments[0] === 'descargar' || segments[0] === 'news' || segments[0] === 'gallery' || segments[0] === 'notifications' || (segments[0] === '(auth)' && aviso === '1') || (segments[0] === '(tabs)' && (segments[1] === 'news' || segments[1] === 'profile'));
  if (user?.role === 'audiovisual' && !newsOnlyAllowed) return <Redirect href="/(tabs)/news" />;

  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.app}>
        <Stack screenOptions={{ animation: 'fade', contentStyle: { backgroundColor: colors.background }, headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Protected guard={Boolean(user) && user?.role !== 'audiovisual' && !hasPilotRestrictions(user, isPreviewing)}>
            <Stack.Screen name="goals" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="team" options={{ animation: 'slide_from_right' }} />
          </Stack.Protected>
          <Stack.Protected guard={Boolean(noticeAccount)}>
            <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
          </Stack.Protected>
          <Stack.Screen name="conditions" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="descargar" />
          <Stack.Screen name="gallery" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="news/videos" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="news/[id]" options={{ animation: 'slide_from_right' }} />
        </Stack>
        <PreviewModeBanner />
        {authenticatedUser && <AppNotices key={authenticatedUser.id} accountId={authenticatedUser.id}
          offerWebPush={Platform.OS === 'web' && Boolean(noticeAccount)} />}
      </View>
    </>
  );
}

export default function RootLayout() {
  return <AuthProvider><View style={styles.app}><RootNavigator /><UpdateController /></View></AuthProvider>;
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  loading: { alignItems: 'center', backgroundColor: colors.background, flex: 1, gap: 20, justifyContent: 'center' },
});
