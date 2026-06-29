// Sign-in screen. On success the auth listener updates the session and the root
// layout's Stack.Protected guard swaps to the (tabs) group automatically.

import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { AppleButton } from '@/components/ui/apple-button';
import { Button } from '@/components/ui/button';
import { GoogleButton } from '@/components/ui/google-button';
import { OrDivider } from '@/components/ui/or-divider';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isAppleSignInSupported, signInWithApple } from '@/lib/apple';
import { signInWithGoogle } from '@/lib/oauth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    // RN Alert is a no-op on web; fall back to the browser dialog.
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function SignIn() {
  const colors = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);

  async function handleSignIn() {
    if (!email || !password) {
      notify('Missing details', 'Enter your email and password.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) notify('Could not sign in', error.message);
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    setGoogleLoading(false);
    if (error) notify('Could not sign in with Google', error);
  }

  async function handleApple() {
    setAppleLoading(true);
    const { error } = await signInWithApple();
    setAppleLoading(false);
    if (error) notify('Could not sign in with Apple', error);
  }

  return (
    <Screen scroll={false} center>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Hillwise</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Sign in to continue
        </Text>
      </View>

      {!isSupabaseConfigured && (
        <Text style={[styles.banner, { color: colors.textSecondary }]}>
          Backend not configured yet — set Supabase keys in .env to enable sign-in.
        </Text>
      )}

      <GoogleButton onPress={handleGoogle} loading={googleLoading} />
      {isAppleSignInSupported && <AppleButton onPress={handleApple} loading={appleLoading} />}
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
        autoComplete="password"
        placeholder="••••••••"
      />

      <Button label="Sign in" onPress={handleSignIn} loading={loading} />

      <View style={styles.footer}>
        <Text style={{ color: colors.textSecondary }}>No account? </Text>
        <Link href="/(auth)/sign-up" style={{ color: colors.accent, fontWeight: '600' }}>
          Create one
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one, marginBottom: Spacing.two },
  title: { fontSize: 34, fontWeight: '700' },
  subtitle: { fontSize: 16 },
  banner: { fontSize: 13, fontStyle: 'italic' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.two },
});
