import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/Buttons';
import { supabase } from '@/services/supabase';
import { colors, radii, spacing, typography } from '@/theme';
import { roleLabels, type UserRole } from '@/types';

interface AccountActivity {
  user_id: string;
  full_name: string;
  role: UserRole;
  last_connection_at: string | null;
  online: boolean;
}

const dateTime = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Santiago',
});

export function AdminConnectionActivity() {
  const [accounts, setAccounts] = useState<AccountActivity[] | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useRef(() => {});

  useFocusEffect(useCallback(() => {
    const client = supabase;
    if (!client) {
      setError('Las conexiones están disponibles con una cuenta real.');
      return;
    }

    let focused = true;
    let inFlight = false;
    refresh.current = () => {
      if (!focused || inFlight || AppState.currentState !== 'active') return;
      inFlight = true;
      setRefreshing(true);

      void (async () => {
        try {
          const { data, error: loadError } = await client.rpc('admin_app_activity');
          if (!focused) return;
          if (loadError?.code === '42501') setAccounts(null);
          if (loadError || !Array.isArray(data)) throw new Error('Respuesta de actividad inválida');
          setAccounts(data);
          setError('');
        } catch {
          if (focused) setError('No se pudo cargar la actividad. Vuelve a intentarlo.');
        } finally {
          inFlight = false;
          if (focused) setRefreshing(false);
        }
      })();
    };

    refresh.current();
    const poll = setInterval(() => refresh.current(), 20_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh.current();
    });
    return () => {
      focused = false;
      clearInterval(poll);
      subscription.remove();
    };
  }, []));

  const onlineCount = accounts?.filter(account => account.online).length;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Conexiones de usuarios</Text>
      {onlineCount !== undefined ? <Text style={styles.count}>{onlineCount} en línea</Text> : null}
      <Text style={styles.detail}>En línea indica actividad con la app abierta en los últimos 2 minutos. Horario de Chile.</Text>
      <AppButton label="Actualizar conexiones" icon="refresh-outline" variant="secondary"
        disabled={refreshing} onPress={() => refresh.current()} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!accounts && !error ? <ActivityIndicator accessibilityLabel="Cargando conexiones" color={colors.primary} /> : null}
      {accounts?.length === 0 ? <Text style={styles.detail}>Aún no hay cuentas registradas.</Text> : null}
      {accounts?.map(account => (
        <View key={account.user_id} style={styles.row}>
          <View style={styles.identity}>
            <Text style={styles.name}>{account.full_name}</Text>
            <Text style={styles.detail}>{roleLabels[account.role]}</Text>
            <Text style={styles.detail}>{account.last_connection_at
              ? `Última conexión · ${dateTime.format(new Date(account.last_connection_at))}`
              : 'Sin conexión registrada'}</Text>
          </View>
          <View style={[styles.status, account.online && styles.onlineStatus]}>
            <Text style={[styles.statusText, account.online && styles.onlineText]}>
              {account.online ? 'En línea' : 'Fuera de línea'}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm },
  title: { color: colors.primary, fontFamily: typography.serif, fontSize: 22 },
  count: { color: colors.success, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  identity: { flex: 1, gap: 3 },
  name: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  status: { backgroundColor: colors.background, borderRadius: radii.pill, padding: spacing.sm },
  onlineStatus: { backgroundColor: colors.softGreen },
  statusText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  onlineText: { color: colors.success },
});
