// Root layout: global providers + auth-gated navigation.
//
// `Stack.Protected` (Expo Router) declaratively gates route groups on the auth
// session, so unauthenticated users only ever reach the (auth) group and
// authenticated users reach the app. Works identically on iOS, Android, and web.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
  },
});

function RootNavigator() {
  const { session, initializing } = useAuth();

  // Avoid a flash of the auth screen before the stored session loads.
  if (initializing) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="route/[id]/index"
          options={{ headerShown: true, title: 'Route', presentation: 'card' }}
        />
        <Stack.Screen
          name="route/[id]/comments"
          options={{ headerShown: true, title: 'Comments' }}
        />
        <Stack.Screen
          name="plan"
          options={{ headerShown: false, presentation: 'card' }}
        />
        <Stack.Screen name="navigate" options={{ headerShown: false }} />
        <Stack.Screen name="saved-routes" options={{ headerShown: true, title: 'Saved routes' }} />
        <Stack.Screen name="completed-activities" options={{ headerShown: true, title: 'Activities' }} />
        <Stack.Screen name="stats" options={{ headerShown: true, title: 'Your Stats' }} />
        <Stack.Screen name="leaderboard" options={{ headerShown: true, title: 'Leaderboard' }} />
        <Stack.Screen name="challenges" options={{ headerShown: true, title: 'Challenges' }} />
        <Stack.Screen name="challenge/[id]" options={{ headerShown: true, title: 'Challenge' }} />
        <Stack.Screen name="segments" options={{ headerShown: true, title: 'Segments' }} />
        <Stack.Screen name="segment/[id]" options={{ headerShown: true, title: 'Segment' }} />
        <Stack.Screen name="ride/[id]/index" options={{ headerShown: true, title: 'Ride' }} />
        <Stack.Screen name="ride/[id]/live" options={{ headerShown: false }} />
        <Stack.Screen name="activity/finish" options={{ headerShown: true, title: 'Save ride' }} />
        <Stack.Screen name="activity/[id]/index" options={{ headerShown: true, title: 'Activity' }} />
        <Stack.Screen name="activity/[id]/comments" options={{ headerShown: true, title: 'Comments' }} />
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings' }} />
        <Stack.Screen name="help" options={{ headerShown: true, title: 'Help Guides' }} />
        <Stack.Screen name="support" options={{ headerShown: true, title: 'Support' }} />
        <Stack.Screen name="whats-new" options={{ headerShown: true, title: "What's New" }} />
      </Stack.Protected>

      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      {/* Legal — reachable whether or not the user is signed in (linked from sign-up). */}
      <Stack.Screen name="privacy" options={{ headerShown: true, title: 'Privacy Policy' }} />
      <Stack.Screen name="terms" options={{ headerShown: true, title: 'Terms of Service' }} />

      {/* Invite teaser — reachable logged-out, like the legal screens. */}
      <Stack.Screen name="join/[rideId]" options={{ headerShown: false }} />

      {/* Spectator track link — reachable logged-out (shared via Share track). */}
      <Stack.Screen name="watch/[token]" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
              <RootNavigator />
              <StatusBar style="auto" />
            </ThemeProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
