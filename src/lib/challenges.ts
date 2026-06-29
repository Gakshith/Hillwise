// Challenges data access: discover/list, detail, join/leave, leaderboard, badges.
import type { ChallengeType } from '@/lib/challenges-core';
import { supabase } from '@/lib/supabase';

export type Challenge = {
  id: string;
  title: string;
  description: string | null;
  type: ChallengeType;
  target: number;
  startsAt: string;
  endsAt: string;
  coverUrl: string | null;
};

export type ChallengeWithMine = Challenge & {
  participantCount: number;
  joined: boolean;
  progress: number;
  completed: boolean;
};

export type LeaderboardEntry = {
  userId: string;
  progress: number;
  completed: boolean;
  name: string | null;
  avatarUrl: string | null;
};

function mapChallenge(r: any): Challenge {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    type: r.type,
    target: r.target,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    coverUrl: r.cover_url,
  };
}

/** All challenges with the caller's participation merged in. */
export async function listChallenges(userId?: string): Promise<ChallengeWithMine[]> {
  const { data: challenges, error } = await supabase
    .from('challenges')
    .select('*')
    .order('ends_at', { ascending: true });
  if (error) throw error;
  const rows = challenges ?? [];
  if (rows.length === 0) return [];

  const { data: parts } = await supabase
    .from('challenge_participants')
    .select('challenge_id, user_id, progress, completed_at')
    .in('challenge_id', rows.map((r: any) => r.id));

  const counts = new Map<string, number>();
  const mine = new Map<string, { progress: number; completed: boolean }>();
  for (const p of parts ?? []) {
    counts.set(p.challenge_id, (counts.get(p.challenge_id) ?? 0) + 1);
    if (p.user_id === userId) mine.set(p.challenge_id, { progress: p.progress, completed: !!p.completed_at });
  }

  return rows.map((r: any) => {
    const m = mine.get(r.id);
    return {
      ...mapChallenge(r),
      participantCount: counts.get(r.id) ?? 0,
      joined: !!m,
      progress: m?.progress ?? 0,
      completed: m?.completed ?? false,
    };
  });
}

export async function getChallenge(id: string): Promise<Challenge | null> {
  const { data, error } = await supabase.from('challenges').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? mapChallenge(data) : null;
}

export async function getLeaderboard(challengeId: string): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase
    .from('challenge_participants')
    .select('user_id, progress, completed_at, profiles(full_name, avatar_url)')
    .eq('challenge_id', challengeId)
    .order('progress', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    userId: r.user_id,
    progress: r.progress,
    completed: !!r.completed_at,
    name: r.profiles?.full_name ?? null,
    avatarUrl: r.profiles?.avatar_url ?? null,
  }));
}

export async function joinChallenge(id: string): Promise<void> {
  const { error } = await supabase.rpc('join_challenge', { p_challenge: id });
  if (error) throw error;
}

export async function leaveChallenge(id: string): Promise<void> {
  const { error } = await supabase.rpc('leave_challenge', { p_challenge: id });
  if (error) throw error;
}

/** Challenges this user has completed (the "badges"). */
export async function getBadges(userId: string): Promise<Challenge[]> {
  const { data, error } = await supabase
    .from('challenge_participants')
    .select('challenges(*)')
    .eq('user_id', userId)
    .not('completed_at', 'is', null);
  if (error) throw error;
  return (data ?? []).map((r: any) => mapChallenge(r.challenges)).filter(Boolean);
}
