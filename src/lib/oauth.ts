// Google sign-in, cross-platform. Web uses Supabase's redirect flow (finished by
// the client's detectSessionInUrl); native opens the system auth browser, then
// exchanges the returned code for a session. No native dev-build dependency.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { extractCode } from '@/lib/oauth-url';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** Start Google OAuth. Returns an error message to show, or null on success/cancel. */
export async function signInWithGoogle(): Promise<{ error: string | null }> {
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    return { error: error?.message ?? null };
  }

  const redirectTo = Linking.createURL('/');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) return { error: error.message };
  if (!data.url) return { error: 'Could not start Google sign-in.' };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return { error: null }; // user dismissed — not an error

  const code = extractCode(result.url);
  if (!code) return { error: 'Google sign-in did not complete.' };
  const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
  return { error: exErr?.message ?? null };
}
