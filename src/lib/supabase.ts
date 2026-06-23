// Supabase client — shared across iOS, Android, and Web.
//
// Configuration comes from public env vars (safe to ship in a client bundle):
//   EXPO_PUBLIC_SUPABASE_URL
//   EXPO_PUBLIC_SUPABASE_ANON_KEY
// See .env.example. Until these are set, `isSupabaseConfigured` is false and the
// app runs in "placeholder mode" so the UI still boots for local/web verification.

import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured =
  supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

if (!isSupabaseConfigured && __DEV__) {
  console.warn(
    '[Hillwise] Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and ' +
      'EXPO_PUBLIC_SUPABASE_ANON_KEY in .env to enable auth and data. ' +
      'Running in placeholder mode.',
  );
}

// On native, persist the session in AsyncStorage. On web, let supabase-js use its
// default localStorage handling (guarded for SSR/static export where window is absent).
export const supabase = createClient(
  // Fall back to harmless placeholders so createClient never throws at import time.
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'public-anon-placeholder',
  {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  },
);

// Native only: pause/resume token auto-refresh with app foreground state.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
