import type { ElevationSample, EffortBucket, LngLat, Vehicle } from '@/lib/types';

export type JoinPolicy = 'open' | 'approval';
export type Visibility = 'public' | 'unlisted';
export type RideStatus = 'open' | 'cancelled' | 'completed';
export type MemberStatus =
  | 'going' | 'pending' | 'waitlisted' | 'left' | 'removed' | 'declined';

/** Immutable route snapshot stored on a ride (rides.route jsonb). */
export type RouteSnapshot = {
  vehicle: Vehicle;
  origin: { label: string; lng: number; lat: number };
  dest: { label: string; lng: number; lat: number };
  distanceM: number;
  ascentM: number;
  descentM: number;
  effortBucket: EffortBucket;
  effortScore: number;
  coordinates: LngLat[];
  profile: ElevationSample[];
};

export type Ride = {
  id: string;
  hostId: string;
  title: string;
  description: string | null;
  vehicle: Vehicle;
  startAt: string; // ISO timestamptz
  endAt: string | null; // ISO timestamptz, optional
  meetLabel: string;
  meetLat: number;
  meetLng: number;
  joinPolicy: JoinPolicy;
  visibility: Visibility;
  capacity: number | null;
  status: RideStatus;
  route: RouteSnapshot | null;
  goingCount: number;
  createdAt: string;
};

export type RideMember = {
  id: string;
  rideId: string;
  userId: string;
  role: 'host' | 'member';
  status: MemberStatus;
  profile?: { username: string | null; fullName: string | null; avatarUrl: string | null };
};

/** Derived display state for a ride. */
export type RideDisplayState = 'upcoming' | 'full' | 'cancelled' | 'completed';
