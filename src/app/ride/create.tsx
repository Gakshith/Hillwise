// Create-ride screen: post a new group ride. Reuses PlaceField for the meeting
// point, VehiclePicker for the vehicle, and a dependency-free text entry for the
// start date/time. Optionally attaches the rider's last planned route as an
// immutable RouteSnapshot.

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlaceField } from '@/components/place-field';
import { Button } from '@/components/ui/button';
import { DateField, TimeField } from '@/components/ui/datetime-field';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { VehiclePicker } from '@/components/vehicle-picker';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getActiveRoute } from '@/lib/active-route';
import { useAuth } from '@/lib/auth';
import { getCurrentLocation } from '@/lib/location';
import { geocode, reverseGeocode, type GeocodeResult } from '@/lib/mapbox';
import { composeRideTimes } from '@/lib/ride-state';
import { createRide, type CreateRideInput } from '@/lib/rides';
import type { JoinPolicy, RouteSnapshot, Visibility } from '@/lib/ride-types';
import type { Vehicle } from '@/lib/types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

function buildRouteSnapshot(meetLabel: string, vehicle: Vehicle): RouteSnapshot | null {
  const pr = getActiveRoute();
  if (!pr) return null;
  const coords = pr.geometry.coordinates;
  const first = coords[0];
  const last = coords[coords.length - 1];
  return {
    vehicle,
    origin: { label: meetLabel, lng: first.lng, lat: first.lat },
    dest: { label: 'Destination', lng: last.lng, lat: last.lat },
    distanceM: pr.geometry.distanceM,
    ascentM: pr.effort.stats.ascentM,
    descentM: pr.effort.stats.descentM,
    effortBucket: pr.effort.bucket,
    effortScore: pr.effort.score,
    coordinates: coords,
    profile: pr.profile,
  };
}

function PillToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.pillRow}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt.value)}
            style={[
              styles.pill,
              { backgroundColor: selected ? colors.accent : colors.backgroundElement },
            ]}>
            <Text style={[styles.pillLabel, { color: selected ? '#ffffff' : colors.text }]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function CreateRide() {
  const colors = useTheme();
  const { session } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [dateText, setDateText] = useState('');
  const [startTimeText, setStartTimeText] = useState('');
  const [endTimeText, setEndTimeText] = useState('');
  const [meetText, setMeetText] = useState('');
  const [meetSel, setMeetSel] = useState<GeocodeResult | null>(null);
  const [capacityText, setCapacityText] = useState('');
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>('open');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [attachRoute, setAttachRoute] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeRoute = getActiveRoute();

  async function onUseMyLocation() {
    const p = await getCurrentLocation();
    if (!p) {
      notify('Location unavailable', 'Allow location access to use this.');
      return;
    }
    const g = await reverseGeocode(p);
    if (g) {
      setMeetText(g.label);
      setMeetSel(g);
    }
  }

  async function onSubmit() {
    if (!session?.user) {
      notify('Sign in required', 'Sign in to post a ride.');
      return;
    }
    if (title.trim().length < 3) {
      notify('Title too short', 'Give the ride a title of at least 3 characters.');
      return;
    }
    if (!meetSel) {
      notify('Meeting point required', 'Pick a meeting point from the suggestions.');
      return;
    }
    const times = composeRideTimes(dateText, startTimeText, endTimeText, new Date());
    if ('error' in times) {
      notify('Check the date & time', times.error);
      return;
    }

    let capacity: number | null = null;
    if (capacityText.trim().length > 0) {
      const n = Number(capacityText);
      if (!Number.isInteger(n) || n <= 0) {
        notify('Invalid capacity', 'Capacity must be a positive whole number, or leave it blank.');
        return;
      }
      capacity = n;
    }

    const route = attachRoute && activeRoute ? buildRouteSnapshot(meetSel.label, vehicle) : null;

    const input: CreateRideInput = {
      title: title.trim(),
      description: description.trim().length > 0 ? description.trim() : undefined,
      vehicle,
      startAt: times.startAt,
      endAt: times.endAt,
      meetLabel: meetSel.label,
      meetLat: meetSel.lat,
      meetLng: meetSel.lng,
      joinPolicy,
      visibility,
      capacity,
      route,
    };

    setSubmitting(true);
    try {
      const id = await createRide(session.user.id, input);
      router.replace(`/ride/${id}`);
    } catch (err) {
      notify('Could not post ride', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Post a ride</Text>

      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Saturday hills" />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="What to expect, pace, snack stops…"
        multiline
        style={styles.multiline}
      />

      <VehiclePicker value={vehicle} onChange={setVehicle} />

      <DateField label="Date" value={dateText} onChange={setDateText} />
      <TimeField label="Start time" value={startTimeText} onChange={setStartTimeText} />
      <TimeField label="End time (optional)" value={endTimeText} onChange={setEndTimeText} />

      <PlaceField
        label="Meeting point"
        value={meetText}
        onChangeText={(t) => {
          setMeetText(t);
          setMeetSel(null);
        }}
        onSelect={setMeetSel}
        search={(q) => geocode(q)}
        placeholder="Where to meet"
        onUseMyLocation={onUseMyLocation}
      />

      <TextField
        label="Capacity (optional)"
        value={capacityText}
        onChangeText={setCapacityText}
        placeholder="Unlimited"
        keyboardType="numeric"
      />

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Who can join</Text>
        <PillToggle
          options={[
            { value: 'open', label: 'Open' },
            { value: 'approval', label: 'Approval' },
          ]}
          value={joinPolicy}
          onChange={setJoinPolicy}
        />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Visibility</Text>
        <PillToggle
          options={[
            { value: 'public', label: 'Public' },
            { value: 'unlisted', label: 'Unlisted' },
          ]}
          value={visibility}
          onChange={setVisibility}
        />
      </View>

      {activeRoute && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: attachRoute }}
          onPress={() => setAttachRoute((v) => !v)}
          style={[
            styles.routeToggle,
            { backgroundColor: colors.backgroundElement, borderColor: colors.border },
          ]}>
          <Text style={{ color: colors.text }}>Attach my last planned route</Text>
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: attachRoute ? colors.accent : 'transparent',
                borderColor: colors.border,
              },
            ]}
          />
        </Pressable>
      )}

      <Button label="Post ride" onPress={onSubmit} loading={submitting} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  multiline: { height: 100, paddingTop: Spacing.two, textAlignVertical: 'top' },
  section: { gap: Spacing.two },
  sectionLabel: { fontSize: 13, fontWeight: '500' },
  pillRow: { flexDirection: 'row', gap: Spacing.two },
  pill: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 999 },
  pillLabel: { fontSize: 14, fontWeight: '600' },
  routeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
});
