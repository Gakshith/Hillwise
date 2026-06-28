// Upload activity photos to the activity-photos bucket. Mirrors the upload
// pattern in src/lib/messages.ts (fetch -> blob -> upload -> getPublicUrl).
import { supabase } from '@/lib/supabase';

export async function uploadActivityPhotos(userId: string, uris: string[]): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < uris.length; i++) {
    const res = await fetch(uris[i]);
    const blob = await res.blob();
    const path = `${userId}/${Date.now()}-${i}.jpg`;
    const { error } = await supabase.storage
      .from('activity-photos')
      .upload(path, blob, { contentType: (blob as Blob).type || 'image/jpeg' });
    if (error) throw error;
    const { data } = supabase.storage.from('activity-photos').getPublicUrl(path);
    urls.push(data.publicUrl);
  }
  return urls;
}
