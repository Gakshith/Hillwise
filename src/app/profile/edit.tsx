// Edit own profile: name, username, bio, default vehicle, and avatar photo.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { PlaceField } from '@/components/place-field';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { VehiclePicker } from '@/components/vehicle-picker';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getCurrentLocation } from '@/lib/location';
import { geocode, reverseGeocode } from '@/lib/mapbox';
import { getMyProfile, updateProfile, uploadAvatar } from '@/lib/profile';
import type { Vehicle } from '@/lib/types';

type HomePlace = { label: string; lng: number; lat: number };

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export default function EditProfile() {
  const colors = useTheme();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ['my-profile', userId],
    queryFn: () => getMyProfile(userId as string),
    enabled: !!userId,
  });

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [home, setHome] = useState<HomePlace | null>(null);
  const [homeText, setHomeText] = useState('');
  const [saving, setSaving] = useState(false);

  // Prefill once the profile loads.
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName ?? '');
    setUsername(profile.username ?? '');
    setBio(profile.bio ?? '');
    setVehicle((profile.defaultVehicle as Vehicle) || 'bike');
    setAvatarUrl(profile.avatarUrl);
    setHomeText(profile.homeLabel ?? '');
    if (profile.homeLabel != null && profile.homeLng != null && profile.homeLat != null) {
      setHome({ label: profile.homeLabel, lng: profile.homeLng, lat: profile.homeLat });
    }
  }, [profile]);

  async function onChangePhoto() {
    if (!userId) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    try {
      const url = await uploadAvatar(userId, result.assets[0].uri);
      setAvatarUrl(url);
      queryClient.invalidateQueries({ queryKey: ['my-profile', userId] });
    } catch (err) {
      notify('Could not upload photo', (err as Error).message);
    }
  }

  async function onSave() {
    if (!userId) return;
    if (bio.length > 300) {
      notify('Bio too long', 'Keep your bio under 300 characters.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile(userId, {
        fullName: fullName.trim() || null,
        username: username.trim() || null,
        bio: bio.trim() || null,
        defaultVehicle: vehicle,
        homeLabel: home?.label ?? null,
        homeLng: home?.lng ?? null,
        homeLat: home?.lat ?? null,
      });
      queryClient.invalidateQueries({ queryKey: ['my-profile', userId] });
      router.back();
    } catch (err) {
      notify('Could not save', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Text style={[styles.heading, { color: colors.text }]}>Edit profile</Text>

      <View style={styles.photoRow}>
        <Avatar url={avatarUrl} name={fullName || username} size={88} />
        <Button label="Change photo" variant="secondary" onPress={onChangePhoto} />
      </View>

      <TextField label="Name" value={fullName} onChangeText={setFullName} placeholder="Your name" />
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        placeholder="username"
        autoCapitalize="none"
      />
      <TextField
        label="Bio"
        value={bio}
        onChangeText={setBio}
        placeholder="A line about you and your rides…"
        multiline
        maxLength={300}
        style={styles.multiline}
      />

      <Text style={[styles.label, { color: colors.textSecondary }]}>Default vehicle</Text>
      <VehiclePicker value={vehicle} onChange={setVehicle} />

      <PlaceField
        label="Home address"
        value={homeText}
        onChangeText={(t) => {
          setHomeText(t);
          setHome(null);
        }}
        onSelect={(p) => {
          setHome(p);
          setHomeText(p.label);
        }}
        search={(q) => geocode(q)}
        placeholder="Set your home for quick routing"
        onUseMyLocation={async () => {
          const loc = await getCurrentLocation();
          if (!loc) return;
          const g = await reverseGeocode(loc);
          if (g) {
            setHome(g);
            setHomeText(g.label);
          }
        }}
      />

      <Button label="Save" onPress={onSave} loading={saving} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 28, fontWeight: '700' },
  photoRow: { alignItems: 'center', gap: Spacing.two, marginVertical: Spacing.two },
  label: { fontSize: 13, fontWeight: '500', marginTop: Spacing.one },
  multiline: { height: 90, paddingTop: Spacing.two, textAlignVertical: 'top' },
});
