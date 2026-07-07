// Komoot-style activity card. Data-only: all values come from props.
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Radii, Spacing, StateOpacity, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CompletedRide } from '@/lib/activities';
import type { ActivityMeta } from '@/lib/activity-meta';
import { timeAgo } from '@/lib/time-ago';
import type { LngLat } from '@/lib/types';
import { metersToFeet, metersToMiles } from '@/lib/units';

export type ActivityCardProps = {
  ride: CompletedRide;
  meta: ActivityMeta;
  showFollow?: boolean;
  onPress?: () => void;
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void;
  onFollow?: () => void;
  liked?: boolean;
};

export function ActivityCard({
  ride, meta, showFollow, onPress, onLike, onComment, onShare, onFollow, liked,
}: ActivityCardProps) {
  const colors = useTheme();
  const coords = (ride.geometry as unknown as { coordinates?: LngLat[] }).coordinates ?? [];
  const mph = ride.avg_speed_mps * 2.23694;

  const stat = (label: string, value: string) => (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
    </View>
  );

  return (
    <Card onPress={onPress} elevation="sm" style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <Avatar url={meta.avatarUrl ?? undefined} name={meta.authorName} size={40} />
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: colors.text }]}>
            {meta.authorName} <Text style={{ color: colors.textSecondary }}>went cycling</Text>
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            {timeAgo(ride.created_at)}{meta.locationLabel ? ` · ${meta.locationLabel}` : ''}
          </Text>
        </View>
        <Ionicons name="globe-outline" size={18} color={colors.textSecondary} />
        {showFollow && !meta.isOwn && (
          <Button
            label="Follow"
            onPress={onFollow ?? (() => {})}
            variant="primary"
            size="sm"
          />
        )}
      </View>

      {/* Title */}
      <Text style={[styles.title, { color: colors.text }]}>{ride.title}</Text>

      {/* Stat grid */}
      <View style={styles.stats}>
        {stat('Time', `${Math.floor(ride.duration_s / 3600)}h ${Math.round((ride.duration_s % 3600) / 60)}m`)}
        {stat('Distance', `${metersToMiles(ride.distance_m).toFixed(1)} mi`)}
        {stat('Speed', `${mph.toFixed(1)} mph`)}
        {stat('Ascent', `${Math.round(metersToFeet(ride.ascent_m))} ft`)}
        {stat('Descent', `${Math.round(metersToFeet(ride.descent_m))} ft`)}
      </View>

      {/* Media: first photo (or map) large, route-map thumbnail tile */}
      <View style={styles.media}>
        {ride.photos[0] ? (
          <Image source={{ uri: ride.photos[0] }} style={styles.photoLarge} />
        ) : (
          coords.length > 1 && <RouteMap coordinates={coords} profile={[]} height={180} />
        )}
        {ride.photos[0] && coords.length > 1 && (
          <View style={styles.thumb}>
            <RouteMap coordinates={coords} profile={[]} height={90} />
          </View>
        )}
      </View>

      {/* Footer: icon+label social actions — bespoke row, keep Pressable + tokens */}
      <View style={[styles.footer, { borderColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Like"
          onPress={onLike}
          style={({ pressed }: any) => [styles.action, pressed && { opacity: StateOpacity.pressed }]}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.accent : colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.likeCount}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Comment"
          onPress={onComment}
          style={({ pressed }: any) => [styles.action, pressed && { opacity: StateOpacity.pressed }]}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.commentCount}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          onPress={onShare}
          style={({ pressed }: any) => [styles.action, pressed && { opacity: StateOpacity.pressed }]}>
          <Ionicons name="share-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>Share</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // ponytail: Card supplies borderRadius+bg+elevation; gap/borderWidth stay for inner layout
  card: { gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth, padding: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, paddingBottom: 0 },
  headerText: { flex: 1 },
  name: { ...Typography.body, fontWeight: '700' },
  sub: { ...Typography.caption },
  title: { ...Typography.h2, fontSize: 20, paddingHorizontal: Spacing.three },
  stats: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.three },
  stat: { gap: 2 },
  statLabel: { ...Typography.caption, fontSize: 11 },
  statValue: { ...Typography.body, fontWeight: '700' },
  media: { gap: Spacing.two, paddingHorizontal: Spacing.three },
  photoLarge: { width: '100%', height: 200, borderRadius: Radii.md },
  thumb: { position: 'absolute', right: 8, bottom: 8, width: 110, height: 90, borderRadius: Radii.sm, overflow: 'hidden' },
  footer: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: Spacing.two, paddingHorizontal: Spacing.three, paddingBottom: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { ...Typography.label, fontSize: 13 },
});
