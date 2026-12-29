import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { newsService } from '@/services/newsService';
import { colors, radii, spacing, typography } from '@/theme';

import type { NewsArticle } from '@/types';

import { NewsVideoSurface } from './NewsVideoSurface';

function useVideoSource(path: string, attempt = 0, preview = false) {
  const [result, setResult] = useState<{ path: string; attempt: number; source?: string; error?: boolean }>();

  useEffect(() => {
    let active = true;
    newsService.resolveArticleVideo(path, preview, attempt > 0).then(
      source => { if (active) setResult({ path, attempt, source }); },
      () => { if (active) setResult({ path, attempt, error: true }); },
    );
    return () => { active = false; };
  }, [attempt, path, preview]);

  return result?.path === path && result.attempt === attempt ? result : undefined;
}

export function NewsVideoPreview({ path }: { path: string }) {
  const media = useVideoSource(path, 0, true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!media?.source || failed) return null;

  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, !ready && styles.loadingPreview]}>
      <NewsVideoSurface source={media.source} preview onReady={() => setReady(true)} onError={() => setFailed(true)} />
    </View>
  );
}

export function NewsVideoFrame({ article, maxHeight }: { article: NewsArticle; maxHeight: number }) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState(article.videoAspectRatio ?? 16/9);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reaction, setReaction] = useState<{ count:number; liked:boolean }>();
  const [reactionError, setReactionError] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingReaction = useRef(false);
  const media = useVideoSource(article.videoPath!, attempt);
  const portrait = ratio < 1;
  const frameRatio = portrait ? ratio : 16/9;

  useEffect(() => {
    let active = true;
    newsService.videoReaction(article.id).then(
      value => { if (active) setReaction(value); },
      () => { if (active) setReactionError(true); },
    );
    return () => { active = false; };
  }, [article.id]);

  async function react() {
    if (savingReaction.current) return;
    savingReaction.current = true;
    setSaving(true);
    setReactionError(false);
    try {
      setReaction(await newsService.videoReaction(article.id,reaction ? !reaction.liked : undefined));
    } catch { setReactionError(true); }
    finally { savingReaction.current = false; setSaving(false); }
  }

  const unavailable = saving || (!reaction && !reactionError);
  return (
    <View style={[styles.player,{aspectRatio:frameRatio,maxWidth:Math.min(1100,maxHeight*frameRatio)}]}>
      {failed || media?.error ? (
        <Pressable accessibilityRole="button" onPress={() => { setFailed(false); setAttempt(value => value + 1); }} style={styles.retry}>
          <Text style={styles.text} accessibilityLiveRegion="polite">No se pudo reproducir el video. Volver a intentar</Text>
        </Pressable>
      ) : media?.source ? (
        <NewsVideoSurface source={media.source} reel={portrait} muted={portrait&&muted} paused={portrait&&paused}
          onAspectRatio={setRatio} onError={() => setFailed(true)} />
      ) : <ActivityIndicator color={colors.surface} accessibilityLabel="Cargando video" />}
      <View style={[styles.actions,portrait&&styles.portraitActions]}>
        <Pressable accessibilityRole="button" accessibilityLabel={reactionError ? 'Reintentar Me gusta' : reaction?.liked ? 'Quitar Me gusta' : 'Me gusta'}
          accessibilityState={{ selected:reaction?.liked, disabled:unavailable }}
          disabled={unavailable} onPress={react} style={styles.action}>
          <Ionicons name={reaction?.liked?'heart':'heart-outline'} color={reaction?.liked?'#ff687b':colors.surface} size={26}/>
        </Pressable>
        <Text accessibilityLabel={reaction ? `${reaction.count} Me gusta` : undefined} style={styles.count}>{reaction?.count??'—'}</Text>
        {reactionError ? <Text accessibilityRole="alert" style={styles.count}>Reintentar</Text> : null}
        {portrait && media?.source && !failed && <>
          <Pressable accessibilityRole="button" accessibilityLabel={paused?'Reproducir':'Pausar'} onPress={()=>setPaused(!paused)} style={styles.action}>
            <Ionicons name={paused?'play':'pause'} color={colors.surface} size={20}/>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={muted?'Activar sonido':'Silenciar'} onPress={()=>setMuted(!muted)} style={styles.action}>
            <Ionicons name={muted?'volume-mute-outline':'volume-high-outline'} color={colors.surface} size={21}/>
          </Pressable>
        </>}
      </View>
    </View>
  );
}

export function NewsArticleVideo({ article, onClose }: { article: NewsArticle; onClose: () => void }) {
  const {height}=useWindowDimensions();
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.modal} accessibilityViewIsModal>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar video" onPress={onClose} style={styles.close}>
          <Ionicons name="close" size={28} color={colors.surface} />
        </Pressable>
        <NewsVideoFrame article={article} maxHeight={Math.max(140,height-155)} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  loadingPreview: { opacity: 0 },
  modal: { flex: 1, backgroundColor: '#07130f', justifyContent: 'center', padding: spacing.lg },
  close: { alignSelf: 'flex-end', borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.16)', padding: spacing.sm, marginBottom: spacing.sm },
  player: { width: '100%', alignSelf: 'center', backgroundColor: '#000', justifyContent: 'center', overflow:'hidden', borderRadius:radii.md },
  actions: { position:'absolute', right:8, top:8, alignItems:'center', gap:4 },
  portraitActions: { top:undefined, bottom:18 },
  action: { width:44,height:44,borderRadius:22,backgroundColor:'rgba(7,19,15,0.72)',alignItems:'center',justifyContent:'center' },
  count: { color:colors.surface,backgroundColor:'rgba(7,19,15,0.72)',paddingHorizontal:6,paddingVertical:2,borderRadius:8,fontFamily:typography.sans,fontWeight:'800',fontSize:12 },
  retry: { padding: spacing.lg, alignSelf: 'center' },
  text: { color: colors.surface, fontFamily: typography.sans, textAlign: 'center' },
});
