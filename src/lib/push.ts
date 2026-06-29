// Push notifications (native only). Registers this device's Expo push token so the
// send-push edge function can reach the user, and routes a tapped notification to
// the screen named in its `data.url`. No-op on web.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

export const isPushSupported = Platform.OS !== 'web';

// Foreground notifications still show a banner.
if (isPushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function easProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  );
}

/**
 * Ask for permission, fetch the Expo push token, and upsert it for this user.
 * Returns the token, or null if unsupported / denied / not configured.
 */
export async function registerPushToken(userId: string): Promise<string | null> {
  if (!isPushSupported || !Device.isDevice) return null;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return null;

  const projectId = easProjectId();
  if (!projectId) {
    // Expo push tokens require an EAS project id (app.json extra.eas.projectId).
    if (__DEV__) console.warn('[Hillwise] No EAS projectId — skipping push registration.');
    return null;
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase
    .from('push_tokens')
    .upsert({ user_id: userId, token, platform: Platform.OS }, { onConflict: 'user_id,token' });
  return token;
}

/** Route a tapped notification (data.url) to the right screen. Returns an unsubscribe. */
export function listenForNotificationTaps(): { remove: () => void } {
  if (!isPushSupported) return { remove: () => {} };
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as never);
  });
  return sub;
}
