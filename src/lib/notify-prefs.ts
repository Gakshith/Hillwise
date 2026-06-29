// Per-user notification preferences (columns on the profile). Opt-out model:
// every category defaults to on.
import { supabase } from '@/lib/supabase';

export type NotifyPrefs = {
  notify_rides: boolean;
  notify_messages: boolean;
  notify_social: boolean;
};

export const DEFAULT_PREFS: NotifyPrefs = {
  notify_rides: true,
  notify_messages: true,
  notify_social: true,
};

export async function getNotifyPrefs(userId: string): Promise<NotifyPrefs> {
  const { data } = await supabase
    .from('profiles')
    .select('notify_rides, notify_messages, notify_social')
    .eq('id', userId)
    .maybeSingle();
  return { ...DEFAULT_PREFS, ...(data ?? {}) };
}

export async function setNotifyPref(userId: string, key: keyof NotifyPrefs, value: boolean): Promise<void> {
  const { error } = await supabase.from('profiles').update({ [key]: value }).eq('id', userId);
  if (error) throw error;
}
