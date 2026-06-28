const mockUpload = jest.fn().mockResolvedValue({ error: null });
const mockGetPublicUrl = jest.fn((p: string) => ({ data: { publicUrl: `https://cdn/${p}` } }));
jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: jest.fn(() => ({ upload: mockUpload, getPublicUrl: mockGetPublicUrl })) } },
}));

// fetch(uri) -> blob
globalThis.fetch = jest.fn().mockResolvedValue({ blob: async () => ({ type: 'image/jpeg' }) }) as unknown as typeof fetch;

import { uploadActivityPhotos } from '@/lib/activity-photos';

describe('uploadActivityPhotos', () => {
  it('uploads each uri under the user folder and returns public urls', async () => {
    const urls = await uploadActivityPhotos('u1', ['file://a.jpg', 'file://b.jpg']);
    expect(mockUpload).toHaveBeenCalledTimes(2);
    expect(mockUpload.mock.calls[0][0]).toMatch(/^u1\//);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/^https:\/\/cdn\/u1\//);
  });

  it('returns [] for no uris', async () => {
    expect(await uploadActivityPhotos('u1', [])).toEqual([]);
  });
});
