import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { BADMINTON_KEY, initialsFrom } from "@/lib/auth";

export type MatchFormat = "singles" | "doubles";
export type MatchSkill = "beginner" | "intermediate" | "advanced" | "any";

export const matchFormats: { value: MatchFormat; label: string; players: number; hint: string }[] = [
  { value: "singles", label: "Singles", players: 2, hint: "1 vs 1 · 2 players" },
  { value: "doubles", label: "Doubles", players: 4, hint: "2 vs 2 · 4 players" },
];

export const matchSkillOptions: { value: MatchSkill; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
  { value: "any", label: "Any level" },
];

export const durationOptions = [
  { value: 60, label: "1 hour" },
  { value: 90, label: "1.5 hours" },
  { value: 120, label: "2 hours" },
  { value: 180, label: "3 hours" },
];

const IST_TIMEZONE = "Asia/Kolkata";

/** Current date in the launch market (Bhopal) as yyyy-mm-dd. */
export function istToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIMEZONE }).format(new Date());
}

/** Current local time in the launch market as HH:mm. */
export function istNowTime() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function addDaysISO(dateISO: string, days: number) {
  const date = new Date(`${dateISO}T00:00:00`);
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat("en-CA").format(date);
}

export function dayLabel(dateISO: string) {
  const today = istToday();
  if (dateISO === today) return "Today";
  if (dateISO === addDaysISO(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${dateISO}T00:00:00`));
}

export function timeLabel(time: string) {
  const [hourRaw, minute] = time.split(":");
  const hour = Number(hourRaw ?? 0);
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${minute ?? "00"} ${suffix}`;
}

export function isPastSlot(dateISO: string, time: string) {
  const today = istToday();
  if (dateISO < today) return true;
  if (dateISO > today) return false;
  return time.slice(0, 5) <= istNowTime();
}

export function costLabel(cost: number | null) {
  if (cost === null || cost === undefined) return null;
  if (Number(cost) === 0) return "Free";
  return `₹${Number(cost) % 1 === 0 ? Number(cost).toFixed(0) : Number(cost).toFixed(2)}/player`;
}

export type MatchRow = {
  id: string;
  host_id: string;
  format: MatchFormat;
  match_date: string;
  start_time: string;
  duration_minutes: number;
  area: string;
  venue_name: string | null;
  city: string;
  skill_level: MatchSkill;
  players_needed: number;
  note: string | null;
  cost_per_player: number | null;
  status: string;
};

export type MatchParticipant = {
  user_id: string;
  is_host: boolean;
  name: string;
  initials: string;
  avatar_url: string | null;
  rating: number;
  skill_level: string;
};

export type MatchWithMeta = MatchRow & {
  participants: MatchParticipant[];
  filled: number;
  spotsLeft: number;
  host: MatchParticipant | null;
};

const MATCH_COLUMNS =
  "id, host_id, format, match_date, start_time, duration_minutes, area, venue_name, city, skill_level, players_needed, note, cost_per_player, status";

async function decorateMatches(rows: MatchRow[]): Promise<MatchWithMeta[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const { data: participants, error } = await supabase
    .from("match_participants")
    .select("match_id, user_id, is_host")
    .in("match_id", ids);
  if (error) throw error;

  const userIds = Array.from(new Set((participants ?? []).map((p) => p.user_id)));
  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in("id", userIds.length > 0 ? userIds : ["00000000-0000-0000-0000-000000000000"]);
  if (profileError) throw profileError;

  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const { data: stats, error: statsError } = await supabase
    .from("player_sport_profiles")
    .select("user_id, rating, skill_level")
    .in("user_id", userIds.length > 0 ? userIds : ["00000000-0000-0000-0000-000000000000"]);
  if (statsError) throw statsError;
  const statsByUser = new Map((stats ?? []).map((s) => [s.user_id, s]));

  return rows.map((row) => {
    const rowParticipants: MatchParticipant[] = (participants ?? [])
      .filter((p) => p.match_id === row.id)
      .map((p) => {
        const profile = profileById.get(p.user_id);
        const name = profile?.full_name?.trim() || "Playr member";
        const stat = statsByUser.get(p.user_id);
        return {
          user_id: p.user_id,
          is_host: p.is_host,
          name,
          initials: initialsFrom(name),
          avatar_url: profile?.avatar_url ?? null,
          rating: stat?.rating ?? 1000,
          skill_level: stat?.skill_level ?? "beginner",
        };
      })
      .sort((a, b) => Number(b.is_host) - Number(a.is_host));

    const filled = rowParticipants.length;
    return {
      ...row,
      participants: rowParticipants,
      filled,
      spotsLeft: Math.max(row.players_needed - filled, 0),
      host: rowParticipants.find((p) => p.is_host) ?? null,
    };
  });
}

/** Upcoming, joinable matches for the Discover feed. */
export function useMatchFeed() {
  return useQuery({
    queryKey: ["matches", "feed"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select(MATCH_COLUMNS)
        .eq("status", "open")
        .gte("match_date", istToday())
        .order("match_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      return decorateMatches((data ?? []) as MatchRow[]);
    },
  });
}

/** Single match with participants for the details page. */
export function useMatch(matchId: string) {
  return useQuery({
    queryKey: ["matches", "detail", matchId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("matches")
        .select(MATCH_COLUMNS)
        .eq("id", matchId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [decorated] = await decorateMatches([data as MatchRow]);
      return decorated ?? null;
    },
  });
}

/** Every match the current user hosts or joined, newest schedule first. */
export function useMyMatches() {
  return useQuery({
    queryKey: ["matches", "mine"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) return [];

      const { data: rows, error } = await supabase
        .from("match_participants")
        .select("match_id")
        .eq("user_id", user.id);
      if (error) throw error;
      const ids = Array.from(new Set((rows ?? []).map((r) => r.match_id)));
      if (ids.length === 0) return [];

      const { data, error: matchError } = await supabase
        .from("matches")
        .select(MATCH_COLUMNS)
        .in("id", ids)
        .order("match_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (matchError) throw matchError;
      return decorateMatches((data ?? []) as MatchRow[]);
    },
  });
}

export type MatchState =
  | "open"
  | "full"
  | "cancelled"
  | "completed"
  | "awaiting_result"
  | "awaiting_confirmation"
  | "result_confirmed"
  | "result_disputed";

export const matchStateLabels: Record<MatchState, string> = {
  open: "OPEN",
  full: "FULL",
  cancelled: "CANCELLED",
  completed: "COMPLETED",
  awaiting_result: "AWAITING RESULT",
  awaiting_confirmation: "AWAITING RESULT CONFIRMATION",
  result_confirmed: "RESULT CONFIRMED",
  result_disputed: "RESULT DISPUTED",
};

/** Derives the display state of a match from its status and schedule. */
export function matchState(match: Pick<MatchWithMeta, "status" | "match_date" | "start_time" | "spotsLeft">): MatchState {
  if (match.status === "cancelled") return "cancelled";
  if (match.status === "completed") return "result_confirmed";
  if (match.status === "awaiting_confirmation") return "awaiting_confirmation";
  if (match.status === "disputed") return "result_disputed";
  if (isPastSlot(match.match_date, match.start_time)) return "awaiting_result";
  if (match.spotsLeft === 0) return "full";
  return "open";
}

/** A match is in the past once its start time has passed. */
export function isFinishedMatch(match: Pick<MatchWithMeta, "status" | "match_date" | "start_time">) {
  return (
    match.status === "completed" ||
    match.status === "awaiting_confirmation" ||
    match.status === "disputed" ||
    (match.status !== "cancelled" && isPastSlot(match.match_date, match.start_time))
  );
}

export type CreateMatchInput = {
  format: MatchFormat;
  matchDate: string;
  startTime: string;
  durationMinutes: number;
  area: string;
  venueName: string;
  city: string;
  skillLevel: MatchSkill;
  note: string;
  costPerPlayer: string;
};

export function useCreateMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateMatchInput) => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      const { data: sport, error: sportError } = await supabase
        .from("sports")
        .select("id")
        .eq("key", BADMINTON_KEY)
        .maybeSingle();
      if (sportError) throw sportError;
      if (!sport) throw new Error("Badminton is not available right now");

      const players = matchFormats.find((f) => f.value === input.format)?.players ?? 4;
      const cost = input.costPerPlayer.trim() === "" ? null : Number(input.costPerPlayer);
      if (cost !== null && (Number.isNaN(cost) || cost < 0 || cost > 100000)) {
        throw new Error("Enter a valid cost per player");
      }

      const { data, error } = await supabase
        .from("matches")
        .insert({
          sport_id: sport.id,
          host_id: user.id,
          format: input.format,
          match_date: input.matchDate,
          start_time: input.startTime,
          duration_minutes: input.durationMinutes,
          area: input.area.trim(),
          venue_name: input.venueName.trim() ? input.venueName.trim() : null,
          city: input.city.trim() || "Bhopal",
          skill_level: input.skillLevel,
          players_needed: players,
          note: input.note.trim() ? input.note.trim() : null,
          cost_per_player: cost,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });
}

export function useJoinMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (matchId: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      // Re-read the match right before inserting so obviously stale UI fails fast.
      const { data: match, error: matchError } = await supabase
        .from("matches")
        .select("status, match_date, start_time, players_needed, skill_level")
        .eq("id", matchId)
        .maybeSingle();
      if (matchError) throw matchError;
      if (!match) throw new Error("This match no longer exists");
      if (match.status === "cancelled") throw new Error("This match was cancelled by the host");
      if (match.status === "full") throw new Error("This match is already full");
      if (isPastSlot(match.match_date, match.start_time)) {
        throw new Error("This match has already started");
      }

      // The final capacity / skill / duplicate checks happen inside a row-locked
      // database trigger, so simultaneous joins can never oversell the last spot.
      const { error } = await supabase
        .from("match_participants")
        .insert({ match_id: matchId, user_id: user.id });
      if (error) {
        if (error.code === "23505" || /duplicate key/i.test(error.message)) {
          throw new Error("You have already joined this match");
        }
        throw new Error(error.message.replace(/^.*?:\s*/, ""));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });
}

export function useLeaveMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (matchId: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      const { data, error } = await supabase
        .from("match_participants")
        .delete()
        .eq("match_id", matchId)
        .eq("user_id", user.id)
        .eq("is_host", false)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Hosts can't leave their own match — cancel it instead");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });
}

/** Host-only: cancels the match instead of leaving it ownerless. */
export function useCancelMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (matchId: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      const { data, error } = await supabase
        .from("matches")
        .update({ status: "cancelled" })
        .eq("id", matchId)
        .eq("host_id", user.id)
        .select("id");
      if (error) throw new Error(error.message.replace(/^.*?:\s*/, ""));
      if (!data || data.length === 0) {
        throw new Error("Only the host can cancel this match");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["matches"] }),
  });
}

const SKILL_RANK: Record<string, number> = { beginner: 1, intermediate: 2, advanced: 3 };

export function skillRank(level: string | null | undefined) {
  return SKILL_RANK[(level ?? "beginner").toLowerCase()] ?? 1;
}

/** Does a player's badminton level satisfy the match requirement? */
export function meetsSkillRequirement(
  matchSkill: string,
  playerSkill: string | null | undefined,
) {
  if (matchSkill === "any") return true;
  return skillRank(playerSkill) >= skillRank(matchSkill);
}

