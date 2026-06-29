// Pure push-notification routing + payload helpers. Dependency-free so both the
// client and the (Deno) send-push edge function can rely on the same logic, and
// so it unit-tests without any native/Expo mocks.

export type NotifyCategory = 'rides' | 'messages' | 'social';

export type NotifyPrefs = {
  notify_rides?: boolean;
  notify_messages?: boolean;
  notify_social?: boolean;
};

const PREF_KEY: Record<NotifyCategory, keyof NotifyPrefs> = {
  rides: 'notify_rides',
  messages: 'notify_messages',
  social: 'notify_social',
};

/** Opt-out model: notify unless the user explicitly turned this category off. */
export function shouldNotify(prefs: NotifyPrefs, category: NotifyCategory): boolean {
  return prefs[PREF_KEY[category]] !== false;
}

export type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound: 'default';
};

/** Fan a single notification out to every registered token for a recipient. */
export function buildExpoMessages(
  tokens: string[],
  payload: { title: string; body: string; data?: Record<string, unknown> },
): ExpoMessage[] {
  return tokens.map((to) => ({
    to,
    title: payload.title,
    body: payload.body,
    ...(payload.data ? { data: payload.data } : {}),
    sound: 'default' as const,
  }));
}
