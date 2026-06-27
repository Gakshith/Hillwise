import { supabase } from '@/lib/supabase';

export type PublicProfile = {
  id: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  defaultVehicle: string;
};

export async function getPublicProfile(id: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_url, bio, default_vehicle')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id, username: data.username, fullName: data.full_name,
    avatarUrl: data.avatar_url, bio: data.bio, defaultVehicle: data.default_vehicle,
  };
}
