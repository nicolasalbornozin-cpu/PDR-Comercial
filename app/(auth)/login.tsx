import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, ImageBackground, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandLogo } from '@/components/BrandLogo';
import { AppButton } from '@/components/Buttons';
import { FormField } from '@/components/FormField';
import { ScreenContainer } from '@/components/ScreenContainer';
import { images } from '@/data/assets';
import { demoAdminUser } from '@/data/mockData';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/authService';
import { colors, radii, shadows, spacing, typography } from '@/theme';
import { isStrongRegistrationPassword } from '@/utils/registration';
import { formatRut, isValidRut } from '@/utils/rut';

export default function LoginScreen() {
  const router = useRouter();
  const { recuperacion } = useLocalSearchParams<{ recuperacion?: string }>();
  const { authMode, isLoading, requestPasswordReset, signIn } = useAuth();
  const [rut, setRut] = useState(authMode === 'demo' ? demoAdminUser.rut : '');
  const [password, setPassword] = useState(authMode === 'demo' ? 'demo1234' : '');
  const [mode, setMode] = useState<'login' | 'recover' | 'request' | 'code'>('login');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [recoveryStatus, setRecoveryStatus] = useState<'automatic' | 'code' | 'waiting'>('waiting');
  const isRecoveryForm = mode === 'recover' || mode === 'code';
  const matching = newPassword.length > 0 && newPassword === confirmation;
  const readyToRecover = isValidRut(rut) && matching && isStrongRegistrationPassword(newPassword)
    && (mode === 'recover' ? recoveryStatus === 'automatic' : /^\d{6,10}$/.test(recoveryCode.trim()));
  const awaitingApproval = mode === 'request' && Boolean(message);
  const showRequestForm = mode === 'request' && !awaitingApproval;
  const title = isRecoveryForm ? 'Restablecer contraseña' : mode === 'request' ? 'Olvidé mi contraseña' : 'Bienvenido';

  useEffect(() => {
    if (recuperacion === 'asistida') setMode('code');
  }, [recuperacion]);

  useEffect(() => {
    if (authMode !== 'supabase') return;
    let mounted = true;
    let checking = false;
    async function refresh() {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const status = await authService.recoveryStatus();
        if (mounted && status !== null) setRecoveryStatus(status);
      } catch {
        // A storage or connection error can be retried on the next refresh.
      } finally {
        checking = false;
      }
    }
    void refresh();
    const poll = setInterval(() => void refresh(), 20_000);
    const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => {
      mounted = false;
      clearInterval(poll);
      foreground.remove();
    };
  }, [authMode]);

  function changeMode(next: typeof mode) {
    setPassword('');
    setNewPassword('');
    setConfirmation('');
    setRecoveryCode('');
    setError('');
    setMessage('');
    setMode(next);
  }

  function handleRutChange(value: string) {
    setRut(formatRut(value));
    setError('');
  }

  function openApprovedRecovery() {
    if (recoveryStatus === 'automatic') setRut('');
    changeMode(recoveryStatus === 'automatic' ? 'recover' : 'code');
  }

  async function handleLogin() {
    if (!isValidRut(rut)) {
      setError('Ingresa un RUT válido.');
      return;
    }
    if (password === '') {
      changeMode('request');
      return;
    }
    setError('');
    try {
      await signIn(rut, password);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'No fue posible iniciar sesión.');
    }
  }

  async function handleResetRequest() {
    if (busy || !isValidRut(rut)) return;
    setBusy(true);
    setRecoveryStatus('waiting');
    setError('');
    setMessage('');
    try {
      await requestPasswordReset(rut);
      setMessage('Solicitud enviada. Si tu cuenta está habilitada, el administrador te entregará el código en privado.');
      const status = await authService.recoveryStatus().catch(() => null);
      if (status !== null) setRecoveryStatus(status);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'No fue posible registrar la solicitud.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRecover() {
    if (busy || !readyToRecover) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'recover') await authService.recoverOnDevice(rut, newPassword, confirmation);
      else await authService.recoverPassword(rut, recoveryCode, newPassword, confirmation);
      setRecoveryStatus('waiting');
      changeMode('login');
      setMessage('Contraseña actualizada. Inicia sesión con tu RUT y tu nueva contraseña.');
    } catch (recoveryError) {
      setError(recoveryError instanceof Error ? recoveryError.message : 'No fue posible restablecer la contraseña.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScreenContainer contentContainerStyle={styles.page} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.mobileFrame}>
        <ImageBackground source={images.park} style={styles.hero}>
          <LinearGradient colors={['rgba(248,247,243,0.12)', colors.background]} locations={[0.48, 1]} style={StyleSheet.absoluteFill} />
          <BrandLogo style={styles.logo} />
        </ImageBackground>

        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {mode !== 'request' ? (
            <Text style={styles.subtitle}>
              {mode === 'recover'
                ? 'Vuelve a ingresar tu RUT y elige tu nueva contraseña.'
                : mode === 'code' ? 'Escribe el código que te entregó el administrador y elige tu nueva contraseña.'
                : 'Ingresa con tu RUT sin puntos ni guion'}
            </Text>
          ) : null}
          <View style={styles.form}>
            {recoveryStatus !== 'waiting' && !showRequestForm ? (
              <View style={styles.notice} accessibilityLiveRegion="polite">
                <Text style={styles.match}>Tu solicitud de recuperación fue aprobada.</Text>
                {!isRecoveryForm && (mode === 'login' || recoveryStatus === 'automatic') ? (
                  <AppButton disabled={busy} label={recoveryStatus === 'automatic' ? 'Crear nueva contraseña' : 'Ya tengo un código'} onPress={openApprovedRecovery} variant="secondary" />
                ) : null}
              </View>
            ) : null}
            {mode === 'request' ? (
              <View style={styles.notice}>
                <Text accessibilityRole="header" style={styles.instructionsTitle}>Cómo recuperar tu contraseña</Text>
                <Text style={styles.instruction}>1. Escribe tu RUT y pulsa «Enviar solicitud» una sola vez.</Text>
                <Text style={styles.instruction}>2. El administrador verifica tu identidad, aprueba la solicitud y te entrega un código en privado.</Text>
                <Text style={styles.instruction}>3. Pulsa «Ya tengo un código». Ingresa tu RUT, el código y confirma tu nueva contraseña.</Text>
                <Text style={styles.instruction}>Si ya enviaste la solicitud, espera el código. Puedes volver a esta pantalla cuando lo recibas.</Text>
              </View>
            ) : null}
            {mode !== 'request' || showRequestForm ? <FormField
              autoCapitalize="characters"
              autoComplete="off"
              editable={!busy}
              icon="card-outline"
              keyboardType="default"
              label="RUT"
              maxLength={12}
              onChangeText={handleRutChange}
              placeholder="12.345.678-9"
              value={rut}
            /> : null}
            {mode === 'login' ? (
              <>
                <FormField icon="lock-closed-outline" label="Contraseña" onChangeText={setPassword} password placeholder="••••••••" value={password} />
                {Platform.OS === 'web' ? (
                  <Text style={styles.notificationTip}>
                    Para activar las notificaciones en <Text style={styles.notificationDevice}>iPhone o iPad</Text>, primero debes agregar PDR Comercial a la pantalla de inicio desde Safari y abrirlo desde ese ícono. La web te mostrará los pasos.
                  </Text>
                ) : null}
              </>
            ) : null}
            {isRecoveryForm ? (
              <>
                {mode === 'code' ? <FormField autoComplete="one-time-code" editable={!busy} icon="key-outline" keyboardType="number-pad" label="Código de recuperación" maxLength={10} onChangeText={(value) => { setRecoveryCode(value); setError(''); }} value={recoveryCode} /> : null}
                <FormField autoCapitalize="none" autoComplete="new-password" confirmed={matching} editable={!busy} icon="lock-closed-outline" label="Nueva contraseña" maxLength={72} onChangeText={(value) => { setNewPassword(value); setError(''); }} password value={newPassword} />
                <Text style={styles.subtitle}>Usa 8 o más caracteres, con mayúscula, minúscula y número.</Text>
                <FormField autoCapitalize="none" autoComplete="new-password" confirmed={matching} editable={!busy} icon="lock-closed-outline" label="Confirmar nueva contraseña" maxLength={72} onChangeText={(value) => { setConfirmation(value); setError(''); }} password value={confirmation} />
                {confirmation ? <Text accessibilityLiveRegion="polite" style={matching ? styles.match : styles.error}>{matching ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.'}</Text> : null}
              </>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {message && (!awaitingApproval || recoveryStatus === 'waiting') ? <Text accessibilityRole="alert" style={styles.success}>{message}</Text> : null}

            {isRecoveryForm ? (
              <>
                <AppButton disabled={!readyToRecover} label="Guardar nueva contraseña" loading={busy} onPress={handleRecover} />
                <AppButton disabled={busy} label="Volver a la guía de recuperación" onPress={() => changeMode('request')} variant="ghost" />
                <AppButton disabled={busy} label="Volver a iniciar sesión" onPress={() => changeMode('login')} variant="secondary" />
              </>
            ) : mode === 'request' ? (
              <>
                {showRequestForm ? <AppButton disabled={!isValidRut(rut)} label="Enviar solicitud" loading={busy} onPress={handleResetRequest} /> : null}
                <AppButton disabled={busy} label="Ya tengo un código" onPress={() => changeMode('code')} variant="ghost" />
                <AppButton disabled={busy} label="Volver a iniciar sesión" onPress={() => changeMode('login')} variant="secondary" />
              </>
            ) : (
              <>
                <AppButton label="Iniciar sesión" loading={isLoading} onPress={handleLogin} />
                <AppButton label="Primera vez · Crear contraseña" onPress={() => router.push('/(auth)/register')} variant="secondary" />
                <Pressable accessibilityRole="button" onPress={() => changeMode('request')} style={styles.forgotButton}>
                  <Text style={styles.link}>Olvidé mi contraseña</Text>
                </Pressable>
              </>
            )}
          </View>
          <View style={styles.demoTag}>
            <Ionicons color={colors.secondary} name="shield-checkmark-outline" size={16} />
            <Text style={styles.demoText}>{authMode === 'demo' ? 'Modo demostración activo' : 'Acceso para dotación habilitada'}</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Ionicons color={colors.gold} name="leaf-outline" size={25} />
          <Text style={styles.footerText}>Tu avance, tus metas y tu equipo{`\n`}en un solo lugar.</Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', backgroundColor: colors.background },
  mobileFrame: { flex: 1, maxWidth: 520, width: '100%' },
  hero: { height: 272, overflow: 'hidden' },
  logo: { alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: radii.md, marginTop: 23, paddingHorizontal: 18, paddingVertical: 11 },
  card: { ...shadows.floating, backgroundColor: colors.surface, borderRadius: radii.xl, marginHorizontal: spacing.xl, marginTop: -64, padding: spacing.xxl },
  title: { color: colors.primary, fontFamily: typography.serif, fontSize: 34, fontWeight: '600' },
  subtitle: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 14, marginTop: 4 },
  form: { gap: 15, marginTop: 24 },
  notificationTip: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 13, lineHeight: 19 },
  notificationDevice: { fontWeight: '700' },
  error: { color: colors.danger, fontFamily: typography.sans, fontSize: 12, lineHeight: 17 },
  match: { color: colors.success, fontFamily: typography.sans, fontSize: 12, lineHeight: 17 },
  notice: { backgroundColor: colors.softGreen, borderRadius: radii.md, gap: spacing.sm, padding: spacing.md },
  instructionsTitle: { color: colors.primary, fontFamily: typography.sans, fontSize: 15, fontWeight: '700' },
  instruction: { color: colors.textMuted, fontFamily: typography.sans, fontSize: 14, lineHeight: 20 },
  success: { backgroundColor: colors.softGreen, borderRadius: radii.sm, color: colors.success, fontFamily: typography.sans, fontSize: 12, lineHeight: 17, padding: spacing.md },
  forgotButton: { alignItems: 'center', paddingVertical: spacing.sm },
  link: { color: colors.primary, fontFamily: typography.sans, fontSize: 12, fontWeight: '700' },
  demoTag: { alignItems: 'center', alignSelf: 'center', backgroundColor: colors.softGreen, borderRadius: radii.pill, flexDirection: 'row', gap: 6, marginTop: 17, paddingHorizontal: 12, paddingVertical: 7 },
  demoText: { color: colors.secondary, fontFamily: typography.sans, fontSize: 10, fontWeight: '700' },
  footer: { alignItems: 'center', gap: 7, paddingBottom: 30, paddingTop: 27 },
  footerText: { color: colors.textMuted, fontFamily: typography.serif, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
