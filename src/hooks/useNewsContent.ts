import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { NewsContent, newsService } from '@/services/newsService';
import { supabase } from '@/services/supabase';

const emptyContent: NewsContent = { articles: [], gallery: [], sections: [] };
let sharedContent = emptyContent;
let requestVersion = 0;
let loadedAt = 0;
let pending: Promise<void> | undefined;
let stopWatching: (() => void) | undefined;
type NewsState = { content: NewsContent; loading: boolean; error: string };
let sharedState: NewsState = { content: emptyContent, loading: true, error: '' };
const listeners = new Set<(state: NewsState) => void>();

function publish(state: NewsState) {
  sharedState = state;
  listeners.forEach(listener => listener(state));
}

export function resetNewsContentCache() {
  requestVersion += 1;
  loadedAt = 0;
  pending = undefined;
  sharedContent = emptyContent;
  publish({ content: emptyContent, loading: true, error: '' });
}

function loadContent(force = false): Promise<void> {
  if (!force && pending) return pending;
  if (!force && Date.now() - loadedAt < 30_000) return Promise.resolve();
  const version = ++requestVersion;
  const request = newsService.getContent().then(next => {
    if (version !== requestVersion) return;
    sharedContent = next;
    loadedAt = Date.now();
    publish({ content: next, loading: false, error: '' });
  }).catch(() => {
    if (version === requestVersion) publish({ content: sharedContent, loading: false, error: 'No fue posible cargar las noticias.' });
  }).finally(() => {
    if (pending === request) pending = undefined;
  });
  pending = request;
  return request;
}

function startWatching() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    loadedAt = 0;
    clearTimeout(timer);
    timer = setTimeout(() => { void loadContent(true); }, 250);
  };
  const appState = AppState.addEventListener('change', state => { if (state === 'active') void loadContent(); });
  const channel = supabase?.channel('news-content-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'news_articles' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_images' }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'news_sections' }, changed)
    .subscribe();
  return () => {
    clearTimeout(timer);
    appState.remove();
    if (channel) void supabase?.removeChannel(channel);
  };
}

export function useNewsContent() {
  const [state, setState] = useState(sharedState);
  useEffect(() => {
    listeners.add(setState);
    setState(sharedState);
    stopWatching ??= startWatching();
    return () => {
      listeners.delete(setState);
      if (!listeners.size) {
        stopWatching?.();
        stopWatching = undefined;
      }
    };
  }, []);

  useFocusEffect(useCallback(() => { void loadContent(); }, []));
  const refresh = useCallback(() => loadContent(true), []);
  return { ...state, refresh };
}
