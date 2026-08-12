import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

export const BADMINTON_KEY = "badminton";
export const DEFAULT_RATING = 1000;

export type SkillLevel = "beginner" | "intermediate" | "advanced";

export const skillLevels: { value: SkillLevel; label: string; hint: string }[] = [
  { value: "beginner", label: "Beginner", hint: "New to the game or play casually" },
  { value: "intermediate", label: "Intermediate", hint: "Play regularly, know the rules and shots" },
  { value: "advanced", label: "Advanced", hint: "Competitive, club or tournament level" },
];

export const playFrequencies = [
  { value: "less_than_weekly", label: "Less than once a week" },
  { value: "1_2_weekly", label: "1–2 times a week" },
  { value: "3_4_weekly", label: "3–4 times a week" },
  { value: "5_plus_weekly", label: "5+ times a week" },
] as const;

export type Profile = {
  id: string;
  full_name: string;
  /** Comes from the auth session, never from a readable profiles column. */
  email: string | null;
  city: string;
  avatar_url: string | null;
  onboarding_completed: boolean;
};

export function initialsFrom(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PL";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function useCurrentUser() {
  return useQuery({
    queryKey: ["auth", "user"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return data.user ?? null;
    },
    staleTime: 30_000,
  });
}

export function useProfile() {
  const { data: user } = useCurrentUser();
  return useQuery({
    queryKey: ["profile", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, city, avatar_url, onboarding_completed")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { ...data, email: user!.email ?? null } as Profile;
    },
  });
}

export function usePlayerSportProfile() {
  const { data: user } = useCurrentUser();
  return useQuery({
    queryKey: ["player-sport-profile", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("player_sport_profiles")
        .select("*, sports(key, name)")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

/** Only allow same-origin relative paths as a post-login destination. */
export function safeRedirect(value: unknown, fallback = "/home") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}
