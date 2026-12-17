import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { supabase } from '@/services/supabase';

const heartbeatIntervalMs = 45_000;

export function useAppActivity(userId?: string) {
  useEffect(() => {
    const client = supabase;
    if (!userId || !client) return;

    let interval: ReturnType<typeof setInterval> | undefined;
    let sending = false;

    const reportActivity = async () => {
      if (sending) return;
      sending = true;
      try {
        await client.rpc('record_app_activity');
      } catch {
        // The next heartbeat retries after a temporary network interruption.
      } finally {
        sending = false;
      }
    };

    function updateAppState(state: AppStateStatus) {
      clearInterval(interval);
      if (state === 'active') {
        void reportActivity();
        interval = setInterval(() => void reportActivity(), heartbeatIntervalMs);
      }
    }

    const subscription = AppState.addEventListener('change', updateAppState);
    updateAppState(AppState.currentState);
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [userId]);
}
