// Only mergeLive (pure) is unit-tested here. Mock supabase so importing the
// hook module doesn't pull AsyncStorage into the jest runner.
jest.mock('@/lib/supabase', () => ({ supabase: { channel: jest.fn(), from: jest.fn(), rpc: jest.fn(), removeChannel: jest.fn() } }));

import { mergeLive } from '@/hooks/use-peloton';

test('mergeLive prefers the newer of snapshot vs broadcast per rider', () => {
  const snapshot = [{ userId: 'u1', lng: 0, lat: 0, updatedAt: 100 }];
  const broadcast = [{ userId: 'u1', lng: 1, lat: 1, updatedAt: 200 }];
  const merged = mergeLive(snapshot, broadcast, 200);
  expect(merged.find((r) => r.userId === 'u1')).toMatchObject({ lng: 1, lat: 1, updatedAt: 200 });
});

test('mergeLive drops riders marked gone', () => {
  const snapshot = [{ userId: 'old', lng: 0, lat: 0, updatedAt: 0 }];
  const merged = mergeLive(snapshot, [], 100_000); // > GONE_MS
  expect(merged).toEqual([]);
});
