// Sign-up screen. Depending on the Supabase project's email-confirmation setting,
// a confirmation email may be required before the session becomes active.

import { Link } from 'expo-router';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { GoogleButton } from '@/components/ui/google-button';
import { OrDivider } from '@/components/ui/or-divider';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithGoogle } from '@/lib/oauth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function SignUp() {
  const colors = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleGoogle() {
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    setGoogleLoading(false);
    if (error) notify('Could not continue with Google', error);
  }

  async function handleSignUp() {
    if (!email || !password) {
      notify('Missing details', 'Enter an email and password.');
      return;
    }
    setLoading(true);
    // The confirmation email links back to the app (deep link on native, site on web).
    const emailRedirectTo = Linking.createURL('/');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo },
    });
    setLoading(false);

    if (error) {
      notify('Could not sign up', error.message);
      return;
    }
    if (!data.session) {
      // Email confirmation required — show an in-app confirmation state.
      setSent(true);
    }
    // If a session is returned, the auth listener routes into the app automatically.
  }

  if (sent) {
    return (
      <Screen scroll={false} center>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Check your email</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            We sent a confirmation link to {email}. Open it to finish signing up — it
            brings you right back here.
          </Text>
        </View>
        <Link href="/(auth)/sign-in" style={{ color: colors.accent, fontWeight: '600' }}>
          Back to sign in
        </Link>
      </Screen>
    );
  }

  return (
    <Screen scroll={false} center>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Join Hillwise
        </Text>
      </View>

      {!isSupabaseConfigured && (
        <Text style={[styles.banner, { color: colors.textSecondary }]}>
          Backend not configured yet — set Supabase keys in .env to enable sign-up.
        </Text>
      )}

      <GoogleButton onPress={handleGoogle} loading={googleLoading} />
      <OrDivider />

      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        placeholder="you@example.com"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        placeholder="At least 6 characters"
      />

      <Button label="Sign up" onPress={handleSignUp} loading={loading} />

      <View style={styles.footer}>
        <Text style={{ color: colors.textSecondary }}>Already have an account? </Text>
        <Link href="/(auth)/sign-in" style={{ color: colors.accent, fontWeight: '600' }}>
          Sign in
        </Link>
      </View>

      <Text style={[styles.legal, { color: colors.textSecondary }]}>
        By signing up you agree to our{' '}
        <Link href="/terms" style={{ color: colors.accent }}>Terms</Link> and{' '}
        <Link href="/privacy" style={{ color: colors.accent }}>Privacy Policy</Link>.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one, marginBottom: Spacing.two },
  title: { fontSize: 34, fontWeight: '700' },
  subtitle: { fontSize: 16 },
  banner: { fontSize: 13, fontStyle: 'italic' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.two },
  legal: { fontSize: 12, textAlign: 'center', marginTop: Spacing.three, lineHeight: 18 },
});
