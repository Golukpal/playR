import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  BADMINTON_KEY,
  DEFAULT_RATING,
  playFrequencies,
  safeRedirect,
  skillLevels,
  type SkillLevel,
} from "@/lib/auth";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/onboarding")({
  validateSearch: (search: Record<string, unknown>): { next?: string | undefined } => ({
    next: typeof search['next'] === "string" ? (search['next'] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Set up your Playr badminton profile" },
      {
        name: "description",
        content:
          "Tell us your badminton level, how often you play and your preferred area in Bhopal so we can match you with the right players.",
      },
      { property: "og:title", content: "Set up your Playr badminton profile" },
      {
        property: "og:description",
        content: "A few quick questions to personalise your badminton matchmaking.",
      },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const [skill, setSkill] = useState<SkillLevel>("beginner");
  const [frequency, setFrequency] = useState<string>("1_2_weekly");
  const [area, setArea] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      if (area.trim().length < 2) throw new Error("Tell us your preferred playing area");

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Your session expired. Please log in again.");

      const { data: sport, error: sportError } = await supabase
        .from("sports")
        .select("id")
        .eq("key", BADMINTON_KEY)
        .single();
      if (sportError) throw sportError;

      const { error } = await supabase.from("player_sport_profiles").upsert(
        {
          user_id: user.id,
          sport_id: sport.id,
          skill_level: skill,
          play_frequency: frequency,
          preferred_area: area.trim(),
          rating: DEFAULT_RATING,
        },
        { onConflict: "user_id,sport_id" },
      );
      if (error) throw error;

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ onboarding_completed: true })
        .eq("id", user.id);
      if (profileError) throw profileError;
    },
    onSuccess: async () => {
      trackEvent("onboarding_completed", {
        props: { skill_level: skill, play_frequency: frequency, has_area: area.trim() !== "" },
      });
      await queryClient.invalidateQueries();
      toast.success("You're all set. Rating starts at 1000.");
      navigate({ to: safeRedirect(search.next), replace: true });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">
          Step 1 of 1
        </p>
        <h1 className="mt-1 text-3xl leading-none sm:text-4xl">Set up your game</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          A few quick answers so we can match you with the right players.
        </p>
      </div>

      <Card className="gap-3 rounded-3xl border-border bg-card p-5 shadow-card">
        <h2 className="text-xl leading-none">What sport do you play?</h2>
        <div className="flex items-center justify-between rounded-2xl border border-primary/40 bg-surface px-4 py-3">
          <span className="font-semibold">Badminton</span>
          <Check className="h-5 w-5 text-primary" />
        </div>
        <p className="text-xs text-muted-foreground">
          More sports are coming to Playr soon.
        </p>
      </Card>

      <Card className="gap-3 rounded-3xl border-border bg-card p-5 shadow-card">
        <h2 className="text-xl leading-none">How would you describe your level?</h2>
        <div className="grid gap-2">
          {skillLevels.map((level) => (
            <button
              key={level.value}
              type="button"
              onClick={() => setSkill(level.value)}
              className={cn(
                "rounded-2xl border px-4 py-3 text-left transition-colors",
                skill === level.value
                  ? "border-primary bg-primary/10"
                  : "border-border bg-surface hover:border-primary/40",
              )}
            >
              <span className="block font-semibold">{level.label}</span>
              <span className="block text-xs text-muted-foreground">{level.hint}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="gap-3 rounded-3xl border-border bg-card p-5 shadow-card">
        <h2 className="text-xl leading-none">How often do you usually play?</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {playFrequencies.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFrequency(option.value)}
              className={cn(
                "rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-colors",
                frequency === option.value
                  ? "border-primary bg-primary/10"
                  : "border-border bg-surface hover:border-primary/40",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="gap-3 rounded-3xl border-border bg-card p-5 shadow-card">
        <h2 className="text-xl leading-none">Preferred playing area</h2>
        <div className="space-y-2">
          <Label htmlFor="area">Area or neighbourhood</Label>
          <Input
            id="area"
            placeholder="e.g. Arera Colony, Bhopal"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </div>
      </Card>

      <Button
        className="w-full rounded-full font-bold"
        disabled={save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? "Saving…" : "Finish setup"}
      </Button>
    </div>
  );
}
