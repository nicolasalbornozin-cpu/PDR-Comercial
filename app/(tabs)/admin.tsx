import { MascotMessage } from '@/components/MascotMessage';
import {IndependentSheetUpload} from '@/components/IndependentSheetUpload';
import {AppUpdateStatus} from '@/components/AppUpdateStatus';
import { RegistrationControls } from '@/components/RegistrationControls';
import { Redirect } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { AdminConnectionActivity } from '@/components/AdminConnectionActivity';
import { AdminNotifications } from '@/components/AdminNotifications';
import { AppButton } from '@/components/Buttons';
import { FormField } from '@/components/FormField';
import { ScreenContainer } from '@/components/ScreenContainer';
import { useAuth } from '@/hooks/useAuth';
import { adminService } from '@/services/adminService';
import { colors, radii, shadows, spacing, typography } from '@/theme';
import { AdminUser, employmentStatusLabels, PasswordResetRequest, roleLabels, UserRole } from '@/types';
import { formatRut } from '@/utils/rut';
import { landingTab } from '@/utils/pilotNavigation';

type AdminSection = 'uploads' | 'users' | 'resets' | 'connections' | 'notices';

const roles: UserRole[] = ['seller', 'coordinator', 'sales_manager', 'commercial_manager', 'sales_director', 'audiovisual', 'admin'];
export default function AdminScreen() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === 'admin' ? <AdminDashboard /> : <Redirect href={landingTab(user)} />;
}

function AdminDashboard() {
  const [section, setSection] = useState<AdminSection>('uploads');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('seller');
  const [teamName, setTeamName] = useState('');
  const [supervisorRut, setSupervisorRut] = useState('');
  const [salesManagerRut, setSalesManagerRut] = useState('');

  const [resetTarget, setResetTarget] = useState<{ account: AdminUser; request: PasswordResetRequest } | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<{ name: string; code: string } | null>(null);

  async function refreshUsers() {
    try {
      const result = await adminService.list();
      setUsers(result.users);
      setResetRequests(result.resetRequests);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No fue posible cargar las cuentas.');
    }
  }

  useEffect(() => {
    let active = true;
    adminService.list()
      .then((result) => {
        if (!active) return;
        setUsers(result.users);
        setResetRequests(result.resetRequests);
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'No fue posible cargar las cuentas.');
      });
    return () => { active = false; };
  }, []);

  const pending = useMemo(() => resetRequests.map((request) => ({
    request,
    account: users.find((account) => account.id === request.userId),
  })).filter((item): item is { request: PasswordResetRequest; account: AdminUser } => Boolean(item.account)), [resetRequests, users]);

  function clearFeedback() {
    setError('');
    setMessage('');
    setRecoveryCode(null);
  }

  async function issueRecoveryCode(account: AdminUser) {
    if (busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const code = await adminService.issueRecoveryCode(account.id);
      setRecoveryCode({ name: account.name, code });
    } catch {
      setError('No fue posible generar el código. Verifica que la cuenta esté activa e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function createUser() {
    clearFeedback();
    setBusy(true);
    try {
      await adminService.createUser({ name, rut, password, role, teamName, supervisorRut, salesManagerRut });
      setMessage('Cuenta creada correctamente. Ya puede iniciar sesión con su RUT.');
      setName(''); setRut(''); setPassword(''); setTeamName(''); setSupervisorRut(''); setSalesManagerRut('');
      await refreshUsers();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'No fue posible crear la cuenta.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(account: AdminUser) {
    clearFeedback();
    setBusy(true);
    try {
      await adminService.setActive(account.id, !account.active);
      setMessage(account.active ? 'Cuenta desactivada.' : 'Cuenta activada.');
      await refreshUsers();
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'No fue posible actualizar la cuenta.');
    } finally {
      setBusy(false);
    }
  }

  async function approveRecovery() {
    if (!resetTarget || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const { account, request } = resetTarget;
      const { code, noticeAvailable } = await adminService.approveRecovery(request.id, account.id);
      setRecoveryCode({ name: account.name, code });
      setMessage(noticeAvailable
        ? 'Solicitud aprobada. El aviso aparecerá en el dispositivo desde el que se hizo la solicitud.'
        : 'Solicitud aprobada. La persona puede usar el código desde «¿Olvidaste tu contraseña?».');
      setResetTarget(null);
      await refreshUsers();
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'No fue posible aprobar la recuperación.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenContainer contentContainerStyle={styles.page} edges={['top', 'left', 'right']}>
      <View style={styles.mobileFrame}>
        <View style={styles.header}>
          <AppHeader />
          <Text style={styles.title}>Administración</Text>
          <Text style={styles.subtitle}>Cuentas, accesos y fotos de datos agregados</Text>
        </View>

        <View style={styles.content}>
          <View style={styles.tabs}>
            {([
              ['uploads', 'Cargas'],
              ['users', 'Cuentas'],
              ['resets', `Accesos${pending.length ? ` (${pending.length})` : ''}`],
              ['connections', 'Conexiones'],
              ['notices', 'Avisos'],
            ] as [AdminSection, string][]).map(([value, label]) => (
              <Pressable key={value} accessibilityRole="tab" accessibilityState={{selected: section === value}}
                disabled={busy} onPress={() => { setSection(value); clearFeedback(); setResetTarget(null); if (value === 'resets') void refreshUsers(); }} style={[styles.tab, section === value && styles.tabActive]}>
                <Text style={[styles.tabText, section === value && styles.tabTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {message ? <Text accessibilityRole="alert" style={styles.success}>{message}</Text> : null}
          {recoveryCode ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Código para {recoveryCode.name}</Text>
              <Text selectable style={styles.cardTitle}>{recoveryCode.code}</Text>
              <Text style={styles.cardText}>Entrega el código en privado después de verificar la identidad de la persona. Se usa una sola vez junto con su RUT.</Text>
              <AppButton label="Ocultar código" variant="secondary" onPress={() => setRecoveryCode(null)} />
            </View>
          ) : null}

          {section === 'uploads' ? <><AppUpdateStatus/><IndependentSheetUpload /></> : null}
          {section === 'connections' ? <AdminConnectionActivity /> : null}
          {section === 'notices' ? <AdminNotifications /> : null}

          {section === 'users' ? (
            <>
              <View style={styles.card}><RegistrationControls /></View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Crear cuenta manual (opcional)</Text>
                <FormField icon="person-outline" label="Nombre completo" onChangeText={setName} placeholder="Nombre y apellido" value={name} />
                <FormField autoCapitalize="characters" icon="card-outline" label="RUT" onChangeText={setRut} placeholder="12.345.678-9" value={rut} />
                <FormField icon="lock-closed-outline" label="Contraseña permanente" onChangeText={setPassword} password placeholder="8+ caracteres, mayúscula, minúscula y número" value={password} />
                <Text style={styles.label}>Perfil</Text>
                <View style={styles.chips}>
                  {roles.map((value) => (
                    <Pressable key={value} onPress={() => setRole(value)} style={[styles.chip, role === value && styles.chipActive]}>
                      <Text style={[styles.chipText, role === value && styles.chipTextActive]}>{roleLabels[value]}</Text>
                    </Pressable>
                  ))}
                </View>
                <FormField icon="people-outline" label="Equipo (opcional)" onChangeText={setTeamName} placeholder="Ej. Equipo Norte" value={teamName} />
                <FormField autoCapitalize="characters" icon="person-outline" label="RUT coordinador (opcional)" onChangeText={setSupervisorRut} placeholder="Sin puntos ni guion" value={supervisorRut} />
                <FormField autoCapitalize="characters" icon="briefcase-outline" label="RUT jefe de ventas (opcional)" onChangeText={setSalesManagerRut} placeholder="Sin puntos ni guion" value={salesManagerRut} />
                <AppButton disabled={!name || !rut || !password} label="Crear cuenta administrada" loading={busy} onPress={createUser} />
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Cuentas existentes</Text>
                {users.map((account, index) => (
                  <View key={account.id} style={[styles.accountRow, index < users.length - 1 && styles.accountBorder]}>
                    <View style={styles.flex}>
                      <Text style={styles.accountName}>{account.name}</Text>
                      <Text style={styles.accountMeta}>{formatRut(account.rut)} · {roleLabels[account.role]} · {employmentStatusLabels[account.employmentStatus ?? 'active']}</Text>
                    </View>
                    <View style={styles.accountActions}>
                      <Pressable disabled={busy} onPress={() => toggleActive(account)} style={[styles.status, account.active ? styles.statusActive : styles.statusInactive]}>
                        <Text style={styles.statusText}>{account.active ? 'Activa' : 'Inactiva'}</Text>
                      </Pressable>
                      {account.active && account.employmentStatus === 'active' && account.rut ? (
                        <Pressable accessibilityRole="button" accessibilityLabel={`Generar código de recuperación para ${account.name}`} disabled={busy} onPress={() => { void issueRecoveryCode(account); }} style={styles.resetButton}>
                          <Text style={styles.resetText}>Generar código</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {section === 'resets' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Solicitudes de recuperación</Text>
              {!pending.length ? <Text style={styles.empty}>No hay solicitudes pendientes.</Text> : pending.map(({ request, account }, index) => (
                <View key={request.id} style={[styles.accountRow, index < pending.length - 1 && styles.accountBorder]}>
                  <View style={styles.flex}>
                    <Text style={styles.accountName}>{account.name}</Text>
                    <Text style={styles.accountMeta}>{formatRut(account.rut)} · {request.requestCount} solicitud(es)</Text>
                  </View>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => setResetTarget({ account, request })} style={styles.resetButton}>
                    <Text style={styles.resetText}>Restablecer cuenta</Text>
                  </Pressable>
                </View>
              ))}
              {resetTarget ? (
                <View style={styles.resetForm}>
                  <MascotMessage compact>¿Aprobar la recuperación para {resetTarget.account.name}? Después de verificar su identidad, comparte el código para que pueda elegir su contraseña.</MascotMessage>
                  <AppButton label="Aceptar recuperación" loading={busy} onPress={approveRecovery} />
                  <AppButton disabled={busy} label="Cancelar" onPress={() => setResetTarget(null)} variant="secondary" />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingBottom: 36 },
  accountActions: { alignItems: 'flex-end', gap: spacing.sm },
  mobileFrame: { maxWidth: 760, width: '100%' },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  title: { color: colors.primary, fontFamily: typography.serif, fontSize: 34, fontWeight: '600', marginTop: spacing.xxl },
  subtitle: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 13, marginTop: 3 },
  content: { gap: spacing.lg, marginTop: spacing.xl, paddingHorizontal: spacing.xl },
  tabs: { backgroundColor: colors.softGreen, borderRadius: radii.pill, flexDirection: 'row', padding: 4 },
  tab: { alignItems: 'center', borderRadius: radii.pill, flex: 1, minHeight: 42, justifyContent: 'center', paddingHorizontal: 5 },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: colors.surface },
  card: { ...shadows.card, backgroundColor: colors.surface, borderRadius: radii.xl, gap: spacing.lg, padding: spacing.xl },
  cardTitle: { color: colors.primary, fontFamily: typography.serif, fontSize: 23, fontWeight: '600' },
  cardText: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 11, lineHeight: 18 },
  label: { color: colors.text, fontFamily: typography.sans, fontSize: 12, fontWeight: '800' },
  cadence: { color: colors.secondary, fontFamily: typography.sans, fontSize: 10, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { backgroundColor: colors.softGreen, borderColor: 'transparent', borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 10, fontWeight: '800' },
  chipTextActive: { color: colors.surface },
  dateRow: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  validation: { alignItems: 'flex-start', borderRadius: radii.md, flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  validationOk: { backgroundColor: colors.softGreen },
  validationError: { backgroundColor: '#FBECE9' },
  validationTitle: { color: colors.text, fontFamily: typography.sans, fontSize: 12, fontWeight: '800' },
  validationText: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 10, lineHeight: 15, marginTop: 3 },
  sheetPicker: { gap: spacing.sm },
  privacy: { alignItems: 'flex-start', backgroundColor: colors.softGreen, borderRadius: radii.md, flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  privacyText: { color: colors.textMuted, flex: 1, fontFamily: typography.sans, fontSize: 10, lineHeight: 16 },
  error: { backgroundColor: '#FBECE9', borderRadius: radii.md, color: colors.danger, fontFamily: typography.sans, fontSize: 11, lineHeight: 17, padding: spacing.md },
  success: { backgroundColor: colors.softGreen, borderRadius: radii.md, color: colors.success, fontFamily: typography.sans, fontSize: 11, lineHeight: 17, padding: spacing.md },
  accountRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm },
  accountBorder: { borderBottomColor: colors.border, borderBottomWidth: 1 },
  accountName: { color: colors.text, fontFamily: typography.sans, fontSize: 12, fontWeight: '800' },
  accountMeta: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 9, marginTop: 4 },
  status: { borderRadius: radii.pill, paddingHorizontal: 11, paddingVertical: 7 },
  statusActive: { backgroundColor: colors.softGreen },
  statusInactive: { backgroundColor: '#FBECE9' },
  statusText: { color: colors.text, fontFamily: typography.sans, fontSize: 9, fontWeight: '900' },
  resetButton: { backgroundColor: colors.goldSoft, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 8 },
  resetText: { color: colors.goldText, fontFamily: typography.sans, fontSize: 9, fontWeight: '900' },
  resetForm: { borderTopColor: colors.border, borderTopWidth: 1, gap: spacing.md, paddingTop: spacing.lg },
  empty: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 12, paddingVertical: spacing.xl, textAlign: 'center' },
});
