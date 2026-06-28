// Completed activities: your own rides (Mine) and nearby public rides (Region).
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ActivityCardLoader } from '@/components/activity-card-loader';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listMyActivities } from '@/lib/activities';
import { listRegionActivities } from '@/lib/activity-feed';
import { useAuth } from '@/lib/auth';
import { getCurrentLocation } from '@/lib/location';

type Segment = 'mine' | 'region';

export default function CompletedActivities() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [segment, setSegment] = useState<Segment>('mine');

  const { data: origin } = useQuery({ queryKey: ['my-location'], queryFn: getCurrentLocation, staleTime: Infinity });

  const mine = useQuery({
    queryKey: ['my-activities', userId],
    queryFn: () => listMyActivities(userId as string),
    enabled: !!userId && segment === 'mine',
  });
  const region = useQuery({
    queryKey: ['region-activities', userId, origin],
    queryFn: () => listRegionActivities(userId as string, origin ?? null),
    enabled: !!userId && segment === 'region',
  });

  const rides = segment === 'mine' ? mine.data : region.data;
  const isLoading = segment === 'mine' ? mine.isLoading : region.isLoading;

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Activities</Text>

      <View style={[styles.segments, { borderColor: colors.border }]}>
        {(['mine', 'region'] as Segment[]).map((s) => (
          <Pressable
            key={s}
            onPress={() => setSegment(s)}
            style={[styles.segment, segment === s && { backgroundColor: colors.accent }]}>
            <Text style={{ color: segment === s ? '#fff' : colors.textSecondary, fontWeight: '700' }}>
              {s === 'mine' ? 'Mine' : 'Interesting in your region'}
            </Text>
          </Pressable>
        ))}
      </View>

      {isLoading && <Text style={{ color: colors.textSecondary }}>Loading…</Text>}

      {!isLoading && (!rides || rides.length === 0) && (
        <View style={styles.empty}>
          <Ionicons name="trophy-outline" size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {segment === 'mine' ? 'No activities yet' : 'Nothing nearby yet'}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {segment === 'mine'
              ? 'Finish a ride in follow mode and it will show up here.'
              : 'Public rides from riders near you will appear here.'}
          </Text>
        </View>
      )}

      <View style={styles.list}>
        {userId &&
          rides?.map((r) => (
            <ActivityCardLoader key={r.id} ride={r} viewerId={userId} showFollow={segment === 'region'} />
          ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  segments: { flexDirection: 'row', borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginTop: Spacing.two },
  segment: { flex: 1, paddingVertical: Spacing.two, alignItems: 'center' },
  empty: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four, paddingHorizontal: Spacing.three },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 14, textAlign: 'center' },
  list: { gap: Spacing.three, marginTop: Spacing.three },
});
