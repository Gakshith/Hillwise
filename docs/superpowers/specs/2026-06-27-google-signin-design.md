# Google Sign-In Design

Date: 2026-06-27
Status: Implemented

## Context
Add "Continue with Google" to the auth screens. Primary consumer-friendly login;
email/password kept as fallback. Email confirmation via custom SMTP is a separate
later slice.

## Decision (brainstormed)
- **Approach:** Supabase `signInWithOAuth({ provider: 'google' })` + `expo-web-browser`
  on native — no new heavy dependency, no dev-build requirement, works web + iOS + Android.
- **Production path:** upgrade native to `@react-native-google-signin` (native picker) later;
  same Supabase backend, so the swap is the only change — no backend/migration rework.

## Implementation
- `src/lib/oauth-url.ts` — pure `extractCode(url)` (regex; unit-tested).
- `src/lib/oauth.ts` — `signInWithGoogle()`: web uses redirect to `window.location.origin`
  (finished by client `detectSessionInUrl`); native opens `WebBrowser.openAuthSessionAsync`,
  then `exchangeCodeForSession(extractCode(url))`. Redirect URI = `Linking.createURL('/')`.
- `src/components/ui/google-button.tsx`, `or-divider.tsx` — UI.
- `(auth)/sign-in.tsx` + `sign-up.tsx` — Google button + "or" divider above email fields.

## External config (user-side, required before it works)
1. Google Cloud Console: OAuth consent screen + OAuth 2.0 **Web** client → client ID + secret.
   Authorized redirect URI: `https://rsjchyjyhxbpssfzobzf.supabase.co/auth/v1/callback`.
2. Supabase → Auth → Providers → Google → paste client ID + secret, enable.
3. Add the web origin + the `hillwise://` scheme to Supabase Auth redirect allow-list.

Until configured, the button surfaces an "Unsupported provider" error via notify().

## Testing
- Unit: `extractCode` (query, fragment, url-decode, none).
- Browser: button + "or" divider render on sign-in/sign-up (verified, no console errors).
- Round-trip verified after the external config lands.

## Risks
- Native redirect needs the `hillwise` scheme in Supabase allow-list (else loops back unauthenticated).
- App Store: offering Google sign-in obliges adding Apple Sign-In later (separate slice).
