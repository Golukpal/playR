import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { STARTING_RATING } from "@/lib/rating";

/**
 * Playr player statistics.
 *
 * Everything here is derived from `rating_history`, which the rating engine
 * writes exactly once per player per *confirmed* match result. That makes
 * confirmed results the single source of truth: cancelled matches, disputed
 * results and results still awaiting confirmation never produce a row, so they
 * can never move a statistic. Nothing extra is stored — the numbers below are
 * cheap to compute from a player's own history.
 */

export type StatsEntry = {
  match_id: string;
  outcome: "win" | "loss";
  previous_rating: number;
  new_rating: number;
  rating_change: number;
  created_at: string;
  /** Local (IST) match date, `YYYY-MM-DD`. */
  match_date: string;
};

export type PlayerStats = {
  totalMatches: number;
  wins: number;
  losses: number;
  winPercentage: number;
  currentRating: number;
  highestRating: number;
  lowestRating: number;
  currentWinStreak: number;
  longestWinStreak: number;
  matchesThisMonth: number;
  matchesThisWeek: number;
  ratingChangeThisMonth: number;
};

/** Today in Asia/Kolkata as `YYYY-MM-DD` (matches are scheduled in IST). */
function istToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Monday of the current IST week as `YYYY-MM-DD`. */
export function weekStart(today = istToday()) {
  const date = new Date(`${today}T00:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // Monday = 0
  date.setUTCDate(date.getUTCDate() - weekday);
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM` of the current IST month. */
export function monthStart(today = istToday()) {
  return today.slice(0, 7);
}

const EMPTY_STATS: PlayerStats = {
  totalMatches: 0,
  wins: 0,
  losses: 0,
  winPercentage: 0,
  currentRating: STARTING_RATING,
  highestRating: STARTING_RATING,
  lowestRating: STARTING_RATING,
  currentWinStreak: 0,
  longestWinStreak: 0,
  matchesThisMonth: 0,
  matchesThisWeek: 0,
  ratingChangeThisMonth: 0,
};

/**
 * Reduce a player's confirmed-result history into their statistics.
 *
 * `entries` may arrive in any order; they are sorted oldest-first here so
 * streaks and the rating curve are read chronologically.
 */
export function computeStats(
  entries: StatsEntry[],
  options?: { startingRating?: number; today?: string },
): PlayerStats {
  const start = options?.startingRating ?? STARTING_RATING;
  if (entries.length === 0) {
    return { ...EMPTY_STATS, currentRating: start, highestRating: start, lowestRating: start };
  }

  const today = options?.today ?? istToday();
  const month = monthStart(today);
  const week = weekStart(today);

  const ordered = entries
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  let wins = 0;
  let losses = 0;
  let currentWinStreak = 0;
  let longestWinStreak = 0;
  let matchesThisMonth = 0;
  let matchesThisWeek = 0;
  let ratingChangeThisMonth = 0;
  let highest = ordered[0]!.previous_rating;
  let lowest = ordered[0]!.previous_rating;

  for (const entry of ordered) {
    if (entry.outcome === "win") {
      wins += 1;
      currentWinStreak += 1;
      longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
    } else {
      losses += 1;
      currentWinStreak = 0;
    }

    highest = Math.max(highest, entry.previous_rating, entry.new_rating);
    lowest = Math.min(lowest, entry.previous_rating, entry.new_rating);

    if (entry.match_date.startsWith(month)) {
      matchesThisMonth += 1;
      ratingChangeThisMonth += entry.rating_change;
    }
    if (entry.match_date >= week) matchesThisWeek += 1;
  }

  const total = ordered.length;

  return {
    totalMatches: total,
    wins,
    losses,
    winPercentage: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0,
    currentRating: ordered[total - 1]!.new_rating,
    highestRating: highest,
    lowestRating: lowest,
    currentWinStreak,
    longestWinStreak,
    matchesThisMonth,
    matchesThisWeek,
    ratingChangeThisMonth,
  };
}

/** Statistics for one player, recomputed from their confirmed results. */
export function usePlayerStats(userId: string | undefined) {
  return useQuery({
    queryKey: ["player-stats", userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<PlayerStats> => {
      const { data, error } = await supabase
        .from("rating_history")
        .select(
          "match_id, outcome, previous_rating, new_rating, rating_change, created_at, matches(match_date, status)",
        )
        .eq("user_id", userId!);
      if (error) throw error;

      const entries: StatsEntry[] = (data ?? [])
        // Belt and braces: a confirmed result can never be un-confirmed, but a
        // cancelled match must never count towards statistics.
        .filter((row) => row.matches?.status !== "cancelled")
        .map((row) => ({
          match_id: row.match_id,
          outcome: row.outcome === "win" ? "win" : "loss",
          previous_rating: row.previous_rating,
          new_rating: row.new_rating,
          rating_change: row.rating_change,
          created_at: row.created_at,
          match_date: row.matches?.match_date ?? row.created_at.slice(0, 10),
        }));

      return computeStats(entries);
    },
  });
}
