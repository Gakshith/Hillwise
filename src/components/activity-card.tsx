// Komoot-style activity card. Data-only: all values come from props.
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { RouteMap } from '@/components/route-map';
import { Avatar } from '@/components/ui/avatar';
import { Spacing } from '@/constants/theme';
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
    <Pressable onPress={onPress} style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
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
          <Pressable accessibilityRole="button" accessibilityLabel="Follow" onPress={onFollow} style={[styles.follow, { backgroundColor: colors.accent }]}>
            <Text style={styles.followText}>Follow</Text>
          </Pressable>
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

      {/* Footer */}
      <View style={[styles.footer, { borderColor: colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Like" onPress={onLike} style={styles.action}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.accent : colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.likeCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Comment" onPress={onComment} style={styles.action}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>{meta.commentCount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={onShare} style={styles.action}>
          <Ionicons name="share-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.actionText, { color: colors.textSecondary }]}>Share</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: Spacing.three, gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headerText: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  follow: { paddingHorizontal: Spacing.two, paddingVertical: 6, borderRadius: 999 },
  followText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { gap: 2 },
  statLabel: { fontSize: 11 },
  statValue: { fontSize: 15, fontWeight: '700' },
  media: { gap: Spacing.two },
  photoLarge: { width: '100%', height: 200, borderRadius: 12 },
  thumb: { position: 'absolute', right: 8, bottom: 8, width: 110, height: 90, borderRadius: 10, overflow: 'hidden' },
  footer: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { fontSize: 13, fontWeight: '600' },
});
