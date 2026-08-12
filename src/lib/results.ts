import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type GameScore = { a: number; b: number };
export type ResultStatus = "pending" | "confirmed" | "disputed";

export type MatchResult = {
  id: string;
  match_id: string;
  submitted_by: string;
  team_a: string[];
  team_b: string[];
  games: GameScore[];
  winner_team: "a" | "b";
  status: ResultStatus;
  confirmed_by: string | null;
  confirmed_at: string | null;
  disputed_by: string | null;
  disputed_at: string | null;
  dispute_reason: string | null;
  created_at: string;
};

const RESULT_COLUMNS =
  "id, match_id, submitted_by, team_a, team_b, games, winner_team, status, confirmed_by, confirmed_at, disputed_by, disputed_at, dispute_reason, created_at";

function normalize(row: Record<string, unknown>): MatchResult {
  return {
    ...(row as unknown as MatchResult),
    games: (row['games'] as GameScore[]) ?? [],
  };
}

/** Counts games won by each side. Mirrors the database validation. */
export function gamesWon(games: GameScore[]) {
  return games.reduce(
    (acc, g) => {
      if (g.a > g.b) acc.a += 1;
      else if (g.b > g.a) acc.b += 1;
      return acc;
    },
    { a: 0, b: 0 },
  );
}

/** Winner side from games won, or null when the games don't decide one. */
export function winnerFromGames(games: GameScore[]): "a" | "b" | null {
  const won = gamesWon(games);
  if (won.a === won.b) return null;
  return won.a > won.b ? "a" : "b";
}

/** "21-18, 17-21, 21-16" */
export function scoreLine(games: GameScore[]) {
  return games.map((g) => `${g.a}-${g.b}`).join(", ");
}

/** Client-side check of one badminton game, matching the database rules. */
export function validateGame(game: { a: string; b: string }): string | null {
  if (game.a.trim() === "" && game.b.trim() === "") return null;
  const a = Number(game.a);
  const b = Number(game.b);
  if (!Number.isInteger(a) || !Number.isInteger(b)) return "Enter whole numbers for both sides";
  if (a < 0 || b < 0 || a > 30 || b > 30) return "Scores must be between 0 and 30";
  if (a === b) return "A badminton game cannot end level";
  if (Math.max(a, b) < 21) return "A game is won at 21 points or more";
  return null;
}

export function useMatchResult(matchId: string) {
  return useQuery({
    queryKey: ["match-result", matchId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("match_results")
        .select(RESULT_COLUMNS)
        .eq("match_id", matchId)
        .maybeSingle();
      if (error) throw error;
      return data ? normalize(data as Record<string, unknown>) : null;
    },
  });
}

export type SubmitResultInput = {
  matchId: string;
  teamA: string[];
  teamB: string[];
  games: GameScore[];
};

export function useSubmitResult() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SubmitResultInput) => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      if (input.games.length < 1 || input.games.length > 3) {
        throw new Error("Enter between 1 and 3 games");
      }
      if (!winnerFromGames(input.games)) {
        throw new Error("The games must produce a single winner");
      }

      // The authoritative checks (participants, timing, winner) run in database
      // triggers, so two people can't record conflicting results.
      const { data, error } = await supabase
        .from("match_results")
        .insert({
          match_id: input.matchId,
          submitted_by: user.id,
          team_a: input.teamA,
          team_b: input.teamB,
          games: input.games,
        })
        .select(RESULT_COLUMNS)
        .single();
      if (error) {
        if (error.code === "23505" || /duplicate key/i.test(error.message)) {
          throw new Error("A result was already recorded for this match");
        }
        throw new Error(error.message.replace(/^.*?:\s*/, ""));
      }
      return normalize(data as Record<string, unknown>);
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["match-result", result.match_id] });
      void queryClient.invalidateQueries({ queryKey: ["matches"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      // A confirmed result moves ratings and every derived statistic.
      void queryClient.invalidateQueries({ queryKey: ["rating-changes"] });
      void queryClient.invalidateQueries({ queryKey: ["rating-history"] });
      void queryClient.invalidateQueries({ queryKey: ["player-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["public-player"] });
      void queryClient.invalidateQueries({ queryKey: ["rankings"] });
    },
  });
}

export function useRespondToResult() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      resultId: string;
      matchId: string;
      action: "confirm" | "dispute";
      reason?: string;
    }) => {
      const { error } = await supabase
        .from("match_results")
        .update({
          status: input.action === "confirm" ? "confirmed" : "disputed",
          dispute_reason:
            input.action === "dispute" ? (input.reason?.trim() || null) : null,
        })
        .eq("id", input.resultId)
        .eq("status", "pending");
      if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
    },
    onSuccess: (_data, input) => {
      void queryClient.invalidateQueries({ queryKey: ["match-result", input.matchId] });
      void queryClient.invalidateQueries({ queryKey: ["matches"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      // A confirmed result moves ratings and every derived statistic.
      void queryClient.invalidateQueries({ queryKey: ["rating-changes"] });
      void queryClient.invalidateQueries({ queryKey: ["rating-history"] });
      void queryClient.invalidateQueries({ queryKey: ["player-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["public-player"] });
      void queryClient.invalidateQueries({ queryKey: ["rankings"] });
    },
  });
}
