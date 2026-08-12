import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { SkillTier } from "@/lib/mock-data";

export type PlayerSportStats = {
  skill_level: string;
  play_frequency: string | null;
  preferred_area: string | null;
  preferred_areas: string[];
  rating: number;
  highest_rating: number;
  matches_played: number;
  wins: number;
  losses: number;
  current_streak: number;
};

export type PublicPlayer = {
  id: string;
  full_name: string;
  city: string;
  bio: string | null;
  avatar_url: string | null;
  stats: PlayerSportStats | null;
};

const PLAYER_STATS_COLUMNS =
  "skill_level, play_frequency, preferred_area, preferred_areas, rating, highest_rating, matches_played, wins, losses, current_streak";

export function winPercentage(wins: number, played: number) {
  if (played <= 0) return 0;
  return Math.round((wins / played) * 1000) / 10;
}

export function tierFromLevel(level: string | null | undefined): SkillTier {
  const value = (level ?? "beginner").toLowerCase();
  if (value === "advanced") return "Advanced";
  if (value === "intermediate") return "Intermediate";
  return "Beginner";
}

export function streakLabel(streak: number) {
  if (streak > 0) return `${streak} win${streak === 1 ? "" : "s"}`;
  if (streak < 0) return `${Math.abs(streak)} loss${Math.abs(streak) === 1 ? "" : "es"}`;
  return "None";
}

/** Public player profile (badminton) for any user id. */
export function usePublicPlayer(userId: string | undefined) {
  return useQuery({
    queryKey: ["public-player", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<PublicPlayer | null> => {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, full_name, city, bio, avatar_url")
        .eq("id", userId!)
        .maybeSingle();
      if (error) throw error;
      if (!profile) return null;

      const { data: stats, error: statsError } = await supabase
        .from("player_sport_profiles")
        .select(PLAYER_STATS_COLUMNS)
        .eq("user_id", userId!)
        .maybeSingle();
      if (statsError) throw statsError;

      return { ...profile, stats: (stats as PlayerSportStats) ?? null };
    },
  });
}

export type Rankings = {
  cityRank: number | null;
  cityTotal: number;
  globalRank: number | null;
  globalTotal: number;
};

/** Rating-based rank for a player, both city-wide and across all of Playr. */
export function useRankings(userId: string | undefined, city: string | undefined) {
  return useQuery({
    queryKey: ["rankings", userId, city],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Rankings> => {
      const [{ data: ratings, error }, { data: profiles, error: profileError }] =
        await Promise.all([
          supabase.from("player_sport_profiles").select("user_id, rating"),
          supabase.from("profiles").select("id, city"),
        ]);
      if (error) throw error;
      if (profileError) throw profileError;

      const cityById = new Map((profiles ?? []).map((p) => [p.id, p.city]));
      const rows = (ratings ?? []).slice().sort((a, b) => b.rating - a.rating);
      const mine = rows.find((r) => r.user_id === userId);

      const cityRows = city
        ? rows.filter((r) => cityById.get(r.user_id)?.toLowerCase() === city.toLowerCase())
        : [];

      return {
        globalTotal: rows.length,
        cityTotal: cityRows.length,
        globalRank: mine ? rows.findIndex((r) => r.user_id === userId) + 1 : null,
        cityRank:
          mine && cityRows.length > 0
            ? cityRows.findIndex((r) => r.user_id === userId) + 1 || null
            : null,
      };
    },
  });
}

/** Photos live in a private bucket, so resolve a short-lived signed URL. */
export function useAvatarUrl(avatarPath: string | null | undefined) {
  return useQuery({
    queryKey: ["avatar-url", avatarPath],
    enabled: Boolean(avatarPath),
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const path = avatarPath!;
      if (path.startsWith("http")) return path;
      const { data, error } = await supabase.storage
        .from("player-photos")
        .createSignedUrl(path, 60 * 60);
      if (error) return null;
      return data?.signedUrl ?? null;
    },
  });
}

export type Achievement = {
  id: string;
  label: string;
  description: string;
  earned: boolean;
};

export function achievementsFor(stats: PlayerSportStats | null): Achievement[] {
  const played = stats?.matches_played ?? 0;
  const wins = stats?.wins ?? 0;
  const streak = stats?.current_streak ?? 0;
  const rating = stats?.rating ?? 0;
  const rate = winPercentage(wins, played);

  return [
    {
      id: "first-serve",
      label: "First Serve",
      description: "Played your first badminton match",
      earned: played >= 1,
    },
    {
      id: "first-win",
      label: "First Win",
      description: "Won a match on Playr",
      earned: wins >= 1,
    },
    {
      id: "regular",
      label: "Court Regular",
      description: "Played 10 matches",
      earned: played >= 10,
    },
    {
      id: "hot-streak",
      label: "Hot Streak",
      description: "Won 3 matches in a row",
      earned: streak >= 3,
    },
    {
      id: "sharp-shooter",
      label: "Sharp Shooter",
      description: "60%+ win rate over 10+ matches",
      earned: played >= 10 && rate >= 60,
    },
    {
      id: "rating-climber",
      label: "Rating Climber",
      description: "Reached a rating of 1100",
      earned: rating >= 1100,
    },
    {
      id: "veteran",
      label: "Court Veteran",
      description: "Played 50 matches",
      earned: played >= 50,
    },
  ];
}
