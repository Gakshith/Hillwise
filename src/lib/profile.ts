// Own-profile data access: read, edit fields, and upload an avatar to Storage.
import { supabase } from '@/lib/supabase';

export type MyProfile = {
  id: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  defaultVehicle: string;
  homeLabel: string | null;
  homeLng: number | null;
  homeLat: number | null;
};

export async function getMyProfile(userId: string): Promise<MyProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_url, bio, default_vehicle, home_label, home_lng, home_lat')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id, username: data.username, fullName: data.full_name,
    avatarUrl: data.avatar_url, bio: data.bio, defaultVehicle: data.default_vehicle,
    homeLabel: data.home_label, homeLng: data.home_lng, homeLat: data.home_lat,
  };
}

export type ProfileUpdate = {
  fullName?: string | null;
  username?: string | null;
  bio?: string | null;
  defaultVehicle?: string;
  homeLabel?: string | null;
  homeLng?: number | null;
  homeLat?: number | null;
};

export async function updateProfile(userId: string, patch: ProfileUpdate): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.fullName !== undefined) row.full_name = patch.fullName;
  if (patch.username !== undefined) row.username = patch.username;
  if (patch.bio !== undefined) row.bio = patch.bio;
  if (patch.defaultVehicle !== undefined) row.default_vehicle = patch.defaultVehicle;
  if (patch.homeLabel !== undefined) row.home_label = patch.homeLabel;
  if (patch.homeLng !== undefined) row.home_lng = patch.homeLng;
  if (patch.homeLat !== undefined) row.home_lat = patch.homeLat;
  const { error } = await supabase.from('profiles').update(row).eq('id', userId);
  if (error) {
    if ((error as { code?: string }).code === '23505' || /duplicate|unique/i.test(error.message)) {
      throw new Error('That username is already taken.');
    }
    throw error;
  }
}

/** Upload a picked image to avatars/{userId}/avatar.jpg (upsert) and set avatar_url.
 *  Returns the cache-busted public URL. `uri` comes from expo-image-picker. */
export async function uploadAvatar(userId: string, uri: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  const path = `${userId}/avatar.jpg`;
  const { error: upErr } = await supabase.storage
    .from('avatars')
    .upload(path, blob, { upsert: true, contentType: blob.type || 'image/jpeg' });
  if (upErr) throw upErr;
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  const url = `${data.publicUrl}?t=${Date.now()}`;
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (error) throw error;
  return url;
}
