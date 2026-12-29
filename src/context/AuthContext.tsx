import { createContext, PropsWithChildren, useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';

import { authService } from '@/services/authService';
import { suspendDeviceNotifications } from '@/services/deviceNotifications';
import { clearNewsImageCache } from '@/services/newsService';
import { resetNewsContentCache } from '@/hooks/useNewsContent';
import { clearDashboardCache } from '@/services/snapshotService';
import { User } from '@/types';

interface AuthContextValue {
  user: User | null;
  authenticatedUser: User | null;
  isLoading: boolean;
  isPreviewing: boolean;
  authMode: 'demo' | 'supabase';
  signIn: (rut: string, password: string) => Promise<void>;
  requestPasswordReset: (rut: string) => Promise<void>;
  signOut: () => Promise<void>;
  startPreview: (previewUser: User) => void;
  stopPreview: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [authenticatedUser, setAuthenticatedUser] = useState<User | null>(null);
  const [previewUser, setPreviewUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authenticatedId = authenticatedUser?.id;

  useEffect(() => {
    let mounted = true;
    authService
      .restoreSession()
      .then((restoredUser) => {
        if (mounted) setAuthenticatedUser(restoredUser);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticatedId || !supabase) return;
    let active = true, checking = false;
    const clearAccess = () => {
      if (!active) return;
      clearNewsImageCache(); resetNewsContentCache(); clearDashboardCache();
      setPreviewUser(null); setAuthenticatedUser(null);
    };
    const verify = async () => {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const restored = await authService.restoreSession();
        if (!active) return;
        if (!restored) clearAccess();
        else setAuthenticatedUser(current => JSON.stringify(current) === JSON.stringify(restored) ? current : restored);
      } catch { clearAccess(); } finally { checking = false; }
    };
    const listener = AppState.addEventListener('change',state=>{if(state==='active')void verify();});
    const timer = setInterval(()=>void verify(),60_000);
    const {data:{subscription}} = supabase.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clearAccess();});
    return ()=>{active=false;clearInterval(timer);listener.remove();subscription.unsubscribe();};
  },[authenticatedId]);

  const signIn = useCallback(async (rut: string, password: string) => {
    setIsLoading(true);
    try {
      setPreviewUser(null);
      clearNewsImageCache();
      resetNewsContentCache();
      clearDashboardCache();
      setAuthenticatedUser(await authService.signIn(rut, password));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestPasswordReset = useCallback(async (rut: string) => {
    await authService.requestPasswordReset(rut);
  }, []);

  const signOut = useCallback(async () => {
    setIsLoading(true);
    try {
      await suspendDeviceNotifications(authenticatedId).catch(() => {});
      await authService.signOut();
      clearNewsImageCache();
      resetNewsContentCache();
      clearDashboardCache();
      setPreviewUser(null);
      setAuthenticatedUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [authenticatedId]);

  const startPreview = useCallback((targetUser: User) => {
    if (authenticatedUser?.role !== 'admin') throw new Error('Solo el administrador puede iniciar una vista previa.');
    if (targetUser.role === 'admin') throw new Error('Selecciona un perfil operativo para la vista previa.');
    if (!targetUser.active || targetUser.employmentStatus !== 'active') throw new Error('Error 444');
    setPreviewUser(targetUser);
  }, [authenticatedUser]);

  const stopPreview = useCallback(() => {
    setPreviewUser(null);
  }, []);

  const isPreviewing = Boolean(previewUser && authenticatedUser?.role === 'admin');
  const user = isPreviewing ? previewUser : authenticatedUser;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authenticatedUser,
      isLoading,
      isPreviewing,
      authMode: authService.mode,
      signIn,
      requestPasswordReset,
      signOut,
      startPreview,
      stopPreview,
    }),
    [authenticatedUser, isLoading, isPreviewing, requestPasswordReset, signIn, signOut, startPreview, stopPreview, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
