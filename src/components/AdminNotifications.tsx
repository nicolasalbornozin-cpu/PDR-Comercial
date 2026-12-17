import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppButton } from '@/components/Buttons';
import { FormField } from '@/components/FormField';
import { MascotMessage } from '@/components/MascotMessage';
import {
  defaultNoticeBody, defaultNoticeTitle, notificationService, type NoticeAudience, type NoticeTargets,
} from '@/services/notificationService';
import { colors, radii, spacing, typography } from '@/theme';

const audiences = [
  ['all', 'Todos'],
  ['management', 'Por jefatura'],
  ['team', 'Por equipo'],
  ['person', 'Una persona'],
] as const;

function searchKey(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function AdminNotifications() {
  const [audience, setAudience] = useState<NoticeAudience>('all');
  const [target, setTarget] = useState('');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState(defaultNoticeTitle);
  const [body, setBody] = useState(defaultNoticeBody);
  const [targets, setTargets] = useState<NoticeTargets>();
  const [targetsError, setTargetsError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string>();
  const prior = useRef<{ input: string; id: string } | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    let live = true;
    setTargetsError(false);
    notificationService.targets()
      .then(data => { if (live) setTargets(data); })
      .catch(() => { if (live) setTargetsError(true); });
    return () => { live = false; };
  }, [retry]);

  const choices = audience === 'all' ? [] : targets?.[audience] ?? [];
  const selected = choices.find(choice => choice.id === target);
  const keyword = searchKey(search);
  const matching = audience === 'person' && keyword.length < 2 ? [] :
    choices.filter(choice => searchKey(choice.name + ' ' + (choice.detail ?? '')).includes(keyword));

  async function send() {
    if (inFlight.current || (audience !== 'all' && !selected) || !title.trim() || !body.trim()) return;
    const input = { title: title.trim(), body: body.trim(), audience, target };
    const serialized = JSON.stringify(input);
    const used = prior.current?.input === serialized ? prior.current : { input: serialized, id: randomUUID() };
    prior.current = used;
    inFlight.current = true;
    setSending(true);
    setFeedback(undefined);
    try {
      const result = await notificationService.send({ ...input, requestId: used.id });
      prior.current = null;
      const destination = result.recipients === 1 ? '1 cuenta' : result.recipients + ' cuentas';
      const summary = result.alreadyPublished ? 'Este aviso ya estaba en la campana.' :
        'Aviso guardado en la campana de ' + destination + '.';
      const push = result.pushError ? ' El envío al dispositivo quedó sin confirmar.' : result.accepted || result.failed
        ? ' Avisos aceptados por el servicio push en ' + (result.accepted ?? 0) + ' dispositivos.'
          + (result.failed ? ' No se pudo enviar a ' + result.failed + '.' : '')
        : result.alreadyPublished ? '' : ' Ningún dispositivo de este grupo tiene avisos externos activados.';
      setFeedback(summary + push);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo enviar el aviso.');
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Enviar aviso</Text>
      <Text style={styles.copy}>El aviso queda en la campana. También llega a los dispositivos que autorizaron las notificaciones.</Text>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {audiences.map(([value, label]) => (
          <Pressable key={value} disabled={sending} accessibilityRole="radio" accessibilityState={{ checked: value === audience }}
            onPress={() => { setAudience(value); setTarget(''); setSearch(''); setFeedback(undefined); }}
            style={[styles.option, value === audience && styles.optionActive]}>
            <Text style={[styles.optionText, value === audience && styles.optionTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {audience !== 'all' && (targetsError ?
        <AppButton label="Reintentar destinatarios" variant="secondary" onPress={() => setRetry(value => value + 1)} /> :
        !targets ? <Text style={styles.copy}>Cargando destinatarios…</Text> :
        <>
          <FormField label={audience === 'person' ? 'Buscar por nombre o apellido' : 'Buscar destinatario'}
            icon="search-outline" value={search} editable={!sending}
            onChangeText={value => { setSearch(value); setTarget(''); }} />
          {selected ? <Text style={styles.selection}>{selected.name}</Text> :
            matching.slice(0, 8).map(choice => (
              <Pressable key={choice.id} accessibilityRole="button" disabled={sending}
                onPress={() => setTarget(choice.id)} style={styles.choice}>
                <Text style={styles.optionText}>{choice.name}</Text>
                {choice.detail && choice.detail !== choice.name ? <Text style={styles.copy}>{choice.detail}</Text> : null}
              </Pressable>
            ))}
          {!selected && keyword.length >= 2 && !matching.length ? <Text style={styles.copy}>No se encontraron coincidencias.</Text> : null}
        </>)}
      <FormField label="Título" icon="notifications-outline" value={title} editable={!sending} onChangeText={setTitle} maxLength={80} />
      <Text style={styles.optionText}>Mensaje</Text>
      <TextInput accessibilityLabel="Mensaje" value={body} editable={!sending} onChangeText={setBody} maxLength={300}
        multiline textAlignVertical="top" style={styles.message} />
      <AppButton label="Enviar aviso" icon="send-outline" loading={sending}
        disabled={!title.trim() || !body.trim() || (audience !== 'all' && !selected)} onPress={() => void send()} />
      {feedback ? <MascotMessage>{feedback}</MascotMessage> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, gap: spacing.md, padding: spacing.xl },
  title: { color: colors.primaryDark, fontSize: 26, fontFamily: typography.serif, fontWeight: '600' },
  copy: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { borderRadius: radii.pill, backgroundColor: colors.paleGreen, justifyContent: 'center', minHeight: 42, paddingHorizontal: spacing.md },
  optionActive: { backgroundColor: colors.primary },
  optionText: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  optionTextActive: { color: colors.surface },
  selection: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  choice: { borderBottomWidth: 1, borderColor: colors.border, minHeight: 44, justifyContent: 'center' },
  message: { backgroundColor: colors.paleGreen, borderRadius: radii.md, color: colors.text, fontSize: 15, minHeight: 90, padding: spacing.md },
});
