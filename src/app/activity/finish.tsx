// Ride finished: review computed stats, name it, add photos, save as an activity.
import { useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createCompletedRide } from '@/lib/activities';
import { useAuth } from '@/lib/auth';
import { clearRecordedRide, getRecordedRide } from '@/lib/recorded-ride';
import { rideStats } from '@/lib/ride-stats';
import { metersToFeet, metersToMiles } from '@/lib/units';

export default function FinishActivity() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const recorded = getRecordedRide();
  const [title, setTitle] = useState('Bike ride');
  const [photoUris, setPhotoUris] = useState<string[]>([]);

  const stats = useMemo(() => (recorded ? rideStats(recorded.track) : null), [recorded]);

  const save = useMutation({
    mutationFn: async () => {
      if (!userId || !recorded || !stats) throw new Error('Nothing to save');
      const now = Date.now();
      const startedAt = new Date(now - stats.durationS * 1000).toISOString();
      return createCompletedRide({
        userId,
        title: title.trim() || 'Bike ride',
        vehicle: recorded.vehicle,
        startedAt,
        endedAt: new Date(now).toISOString(),
        track: recorded.track,
        stats,
        photoUris,
        isPublic: true,
      });
    },
    onSuccess: (id) => {
      clearRecordedRide();
      router.replace(`/activity/${id}`);
    },
  });

  if (!recorded || !stats) {
    return (
      <Screen>
        <Text style={{ color: colors.textSecondary }}>No ride to save.</Text>
        <Button label="Back" variant="secondary" onPress={() => router.replace('/(tabs)')} />
      </Screen>
    );
  }

  const coords = recorded.track.points.map((p) => ({ lng: p.lng, lat: p.lat }));
  const tooShort = recorded.track.points.length < 2;

  const addPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 0.7 });
    if (!res.canceled) setPhotoUris((prev) => [...prev, ...res.assets.map((a) => a.uri)]);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.heading, { color: colors.text }]}>Save your ride</Text>

        {coords.length > 1 && <RouteMap coordinates={coords} profile={[]} />}

        <View style={styles.stats}>
          <Stat label="Distance" value={`${metersToMiles(stats.distanceM).toFixed(1)} mi`} colors={colors} />
          <Stat label="Time" value={`${Math.round(stats.durationS / 60)} min`} colors={colors} />
          <Stat label="Ascent" value={`${Math.round(metersToFeet(stats.ascentM))} ft`} colors={colors} />
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Name your ride"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />

        <Button label={`Add photos${photoUris.length ? ` (${photoUris.length})` : ''}`} variant="secondary" onPress={addPhotos} />
        {photoUris.length > 0 && (
          <ScrollView horizontal style={styles.thumbs}>
            {photoUris.map((u) => (
              <Image key={u} source={{ uri: u }} style={styles.thumb} />
            ))}
          </ScrollView>
        )}

        {tooShort && (
          <Text style={{ color: colors.textSecondary }}>
            Not enough GPS data to save — ride a bit further with location enabled.
          </Text>
        )}
        <Button
          label={save.isPending ? 'Saving…' : 'Save activity'}
          onPress={() => !tooShort && save.mutate()}
        />
        <Button
          label="Discard"
          variant="secondary"
          onPress={() => {
            clearRecordedRide();
            router.replace('/(tabs)');
          }}
        />
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingBottom: Spacing.four },
  heading: { fontSize: 24, fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 12 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: Spacing.two },
  thumbs: { flexDirection: 'row' },
  thumb: { width: 80, height: 80, borderRadius: 8, marginRight: Spacing.two },
});
