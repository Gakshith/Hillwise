// Auth context — exposes the current Supabase session to the whole app and is the
// single source of truth the root layout uses to gate protected routes.

import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { listenForNotificationTaps, registerPushToken } from '@/lib/push';
import { supabase } from '@/lib/supabase';

// Native only: when the app opens from an email-confirmation / magic link, exchange
// the `code` for a session. (On web, supabase's detectSessionInUrl handles this.)
async function completeAuthFromUrl(url: string) {
  if (Platform.OS === 'web') return;
  const { queryParams } = Linking.parse(url);
  const code = queryParams?.code;
  if (typeof code === 'string') {
    await supabase.auth.exchangeCodeForSession(code);
  }
}

type AuthContextValue = {
  session: Session | null;
  /** True until the initial session has been loaded from storage. */
  initializing: boolean;
  signOut: () => Promise<void>;
  /** Permanently delete the account (server-side), then sign out. */
  deleteAccount: () => Promise<{ error: string | null }>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setInitializing(false);
      if (data.session) void registerPushToken(data.session.user.id);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_IN' && next) void registerPushToken(next.user.id);
    });

    // Route a tapped notification to the screen named in its data.url.
    const tapSub = listenForNotificationTaps();

    // Complete auth from a deep link (native email confirmation).
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      void completeAuthFromUrl(url);
    });
    Linking.getInitialURL().then((url) => {
      if (url) void completeAuthFromUrl(url);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      linkSub.remove();
      tapSub.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      initializing,
      signOut: async () => {
        await supabase.auth.signOut();
      },
      deleteAccount: async () => {
        const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
        if (error) return { error: error.message };
        await supabase.auth.signOut();
        return { error: null };
      },
    }),
    [session, initializing],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
