import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/**
 * Playr rating service.
 *
 * Single place that owns the Elo configuration and maths. The authoritative
 * calculation runs in the database (so ratings can only change once, on a
 * confirmed result, and never by hand) — the pure functions here mirror it for
 * previews, tests and future tweaks. Change the algorithm here and in
 * `apply_match_ratings` together; nothing else in the app hard-codes it.
 */

/** Rating every new player starts with. */
export const STARTING_RATING = 1000;

/** MVP K-factor. */
export const K_FACTOR = 32;

/** Expected score for a rating facing an opponent rating (0..1). */
export function expectedScore(rating: number, opponentRating: number) {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

/** Average rating of a side. Singles is just that one player. */
export function teamRating(ratings: number[]) {
  if (ratings.length === 0) return STARTING_RATING;
  return ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
}

/**
 * New rating after a match. `won` gives an actual score of 1, otherwise 0.
 * Ratings are whole numbers and can never go negative.
 */
export function nextRating(options: {
  rating: number;
  teamAvg: number;
  opponentAvg: number;
  won: boolean;
  k?: number;
}) {
  const k = options.k ?? K_FACTOR;
  const expected = expectedScore(options.teamAvg, options.opponentAvg);
  const actual = options.won ? 1 : 0;
  return Math.max(0, Math.round(options.rating + k * (actual - expected)));
}

/** "+16" / "-16" / "±0" */
export function formatRatingChange(change: number) {
  if (change === 0) return "±0";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)}`;
}

export type RatingChange = {
  id: string;
  user_id: string;
  match_id: string;
  previous_rating: number;
  new_rating: number;
  rating_change: number;
  outcome: "win" | "loss";
  created_at: string;
};

const RATING_COLUMNS =
  "id, user_id, match_id, previous_rating, new_rating, rating_change, outcome, created_at";

/** Rating changes recorded for one match (empty until the result is confirmed). */
export function useMatchRatingChanges(matchId: string) {
  return useQuery({
    queryKey: ["rating-changes", matchId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rating_history")
        .select(RATING_COLUMNS)
        .eq("match_id", matchId);
      if (error) throw error;
      return (data ?? []) as RatingChange[];
    },
  });
}

/** A player's rating history, newest first. */
export function useRatingHistory(userId: string | undefined, limit = 20) {
  return useQuery({
    queryKey: ["rating-history", userId, limit],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rating_history")
        .select(RATING_COLUMNS)
        .eq("user_id", userId!)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as RatingChange[];
    },
  });
}
