import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { getProductMetrics } from "@/lib/admin-metrics.functions";

/**
 * Product analytics for Playr.
 *
 * Rules of the road:
 * - Events are behavioural only. Never pass names, emails, phone numbers,
 *   dates of birth, bios or free text a player typed. The database rejects
 *   payloads carrying those keys anyway.
 * - Tracking never blocks or breaks a user flow: every call is fire-and-forget
 *   and failures are swallowed.
 */

export const ANALYTICS_EVENTS = [
  "signup_started",
  "signup_completed",
  "onboarding_completed",
  "profile_completed",
  "match_created",
  "match_viewed",
  "match_joined",
  "match_left",
  "match_cancelled",
  "match_completed",
  "result_submitted",
  "result_confirmed",
  "result_disputed",
  "leaderboard_viewed",
  "profile_viewed",
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export const analyticsEventLabels: Record<AnalyticsEvent, string> = {
  signup_started: "Signup started",
  signup_completed: "Signup completed",
  onboarding_completed: "Onboarding completed",
  profile_completed: "Profile completed",
  match_created: "Match created",
  match_viewed: "Match viewed",
  match_joined: "Match joined",
  match_left: "Match left",
  match_cancelled: "Match cancelled",
  match_completed: "Match completed",
  result_submitted: "Result submitted",
  result_confirmed: "Result confirmed",
  result_disputed: "Result disputed",
  leaderboard_viewed: "Leaderboard viewed",
  profile_viewed: "Profile viewed",
};

/** Only low-cardinality, non-identifying values are allowed as properties. */
export type AnalyticsProps = Record<string, string | number | boolean | null>;

type TrackOptions = {
  /** Match the event relates to, when there is one. */
  matchId?: string | null;
  props?: AnalyticsProps;
  /** Skip the user lookup for events fired before an account exists. */
  anonymous?: boolean;
};

const BLOCKED_KEYS = new Set([
  "email",
  "e_mail",
  "full_name",
  "name",
  "phone",
  "password",
  "date_of_birth",
  "dob",
  "bio",
  "address",
  "avatar_url",
]);

function safeProps(props: AnalyticsProps | undefined): AnalyticsProps {
  if (!props) return {};
  const out: AnalyticsProps = {};
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED_KEYS.has(key.toLowerCase())) continue;
    if (typeof value === "string" && value.length > 40) continue;
    out[key] = value;
  }
  return out;
}

export async function track(event: AnalyticsEvent, options: TrackOptions = {}) {
  try {
    let userId: string | null = null;
    if (!options.anonymous) {
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    }
    await supabase.from("analytics_events").insert({
      event,
      user_id: userId,
      match_id: options.matchId ?? null,
      props: safeProps(options.props),
    });
  } catch {
    // Analytics must never surface to the player.
  }
}

/** Fire-and-forget helper for event handlers. */
export function trackEvent(event: AnalyticsEvent, options: TrackOptions = {}) {
  void track(event, options);
}

const seen = new Set<string>();

/**
 * Records a screen/view event once per key for the life of the tab, so
 * re-renders and refetches don't inflate view counts.
 */
export function useTrackView(
  event: AnalyticsEvent,
  options: TrackOptions & { key?: string; enabled?: boolean } = {},
) {
  const { key, enabled = true, matchId, props, anonymous } = options;
  const dedupeKey = `${event}:${key ?? matchId ?? "default"}`;
  const propsKey = JSON.stringify(props ?? {});

  useEffect(() => {
    if (!enabled) return;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    void track(event, {
      ...(matchId ? { matchId } : {}),
      ...(anonymous ? { anonymous } : {}),
      props: JSON.parse(propsKey) as AnalyticsProps,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dedupeKey, enabled, event, propsKey]);
}

/* ---------------------------------- admin --------------------------------- */

export function useIsAdmin() {
  return useQuery({
    queryKey: ["is-admin"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return false;
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", auth.user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (error) return false;
      return Boolean(data);
    },
  });
}

export type ProductMetrics = {
  window_days: number;
  since: string;
  total_users: number;
  new_users: number;
  active_users: number;
  matches_created: number;
  matches_joined: number;
  completed_matches: number;
  results_submitted: number;
  results_confirmed: number;
  results_disputed: number;
  confirmation_rate: number | null;
  dispute_rate: number | null;
  avg_matches_per_active_player: number | null;
  event_counts: { event: AnalyticsEvent; count: number; users: number }[];
  daily: { day: string; events: number; users: number }[];
};

export const metricWindows = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
] as const;

export function useProductMetrics(days: number, enabled = true) {
  // Metrics are computed server-side: the aggregate helper is not callable by
  // signed-in users, and the server function re-checks the admin role.
  const fetchMetrics = useServerFn(getProductMetrics);
  return useQuery({
    queryKey: ["product-metrics", days],
    enabled,
    queryFn: async () => (await fetchMetrics({ data: { days } })) as unknown as ProductMetrics,
  });
}
