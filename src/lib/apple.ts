// Apple sign-in (iOS only). Apple Guideline 4.8 requires "Sign in with Apple"
// whenever a third-party sign-in (Google) is offered. Native Apple auth returns an
// identity token we hand to Supabase's signInWithIdToken — no browser redirect.
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';

import { identityTokenFrom } from '@/lib/apple-credential';
import { supabase } from '@/lib/supabase';

/** True only on iOS, where Apple sign-in is available. */
export const isAppleSignInSupported = Platform.OS === 'ios';

/** Start Apple sign-in. Returns an error message to show, or null on success/cancel. */
export async function signInWithApple(): Promise<{ error: string | null }> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    const token = identityTokenFrom(credential);
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token });
    return { error: error?.message ?? null };
  } catch (e) {
    // User cancelled the native sheet — not an error worth surfacing.
    if (e && typeof e === 'object' && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') {
      return { error: null };
    }
    return { error: e instanceof Error ? e.message : 'Apple sign-in failed.' };
  }
}
