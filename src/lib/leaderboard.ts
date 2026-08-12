import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { initialsFrom } from "@/lib/auth";
import { tierFromLevel, winPercentage } from "@/lib/player";
import type { SkillTier } from "@/lib/mock-data";

/** Win-rate board needs a real sample size so one lucky match can't top it. */
export const WIN_RATE_MIN_MATCHES = 10;

export type LeaderboardMetric = "rating" | "wins" | "winRate";
export type LeaderboardScope = "city" | "global";

export type LeaderboardRow = {
  id: string;
  name: string;
  initials: string;
  city: string;
  avatar_url: string | null;
  tier: SkillTier;
  rating: number;
  matches: number;
  wins: number;
  winRate: number;
  rank: number;
};

export type LeaderboardEntry = Omit<LeaderboardRow, "rank">;

function sortBy(metric: LeaderboardMetric) {
  return (a: LeaderboardEntry, b: LeaderboardEntry) => {
    if (metric === "wins" && b.wins !== a.wins) return b.wins - a.wins;
    if (metric === "winRate" && b.winRate !== a.winRate) return b.winRate - a.winRate;
    if (metric === "winRate" && b.matches !== a.matches) return b.matches - a.matches;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return a.name.localeCompare(b.name);
  };
}

/** Ranked rows for a scope + metric, plus the signed-in player's own standing. */
export function rankEntries(
  entries: LeaderboardEntry[],
  metric: LeaderboardMetric,
): LeaderboardRow[] {
  const eligible =
    metric === "winRate"
      ? entries.filter((entry) => entry.matches >= WIN_RATE_MIN_MATCHES)
      : entries;

  return eligible
    .slice()
    .sort(sortBy(metric))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function scopeEntries(entries: LeaderboardEntry[], scope: LeaderboardScope, city: string | undefined) {
  if (scope === "global" || !city) return entries;
  return entries.filter((entry) => entry.city.toLowerCase() === city.toLowerCase());
}

/** Every badminton player with a rating, ready to be scoped and ranked client-side. */
export function useLeaderboardEntries() {
  return useQuery({
    queryKey: ["leaderboard-entries"],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<LeaderboardEntry[]> => {
      const [{ data: players, error }, { data: profiles, error: profileError }] =
        await Promise.all([
          supabase
            .from("player_sport_profiles")
            .select("user_id, rating, matches_played, wins, skill_level"),
          supabase.from("profiles").select("id, full_name, city, avatar_url"),
        ]);
      if (error) throw error;
      if (profileError) throw profileError;

      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

      return (players ?? []).map((player) => {
        const profile = profileById.get(player.user_id);
        const name = profile?.full_name?.trim() || "Playr player";
        return {
          id: player.user_id,
          name,
          initials: initialsFrom(name),
          city: profile?.city ?? "",
          avatar_url: profile?.avatar_url ?? null,
          tier: tierFromLevel(player.skill_level),
          rating: player.rating,
          matches: player.matches_played,
          wins: player.wins,
          winRate: winPercentage(player.wins, player.matches_played),
        };
      });
    },
  });
}
