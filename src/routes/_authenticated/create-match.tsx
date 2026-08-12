import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { SectionHeader } from "@/components/playr/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/lib/auth";
import {
  durationOptions,
  isPastSlot,
  istToday,
  matchFormats,
  matchSkillOptions,
  useCreateMatch,
  type MatchFormat,
  type MatchSkill,
} from "@/lib/matches";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/create-match")({
  head: () => ({
    meta: [
      { title: "Create a badminton match — Playr" },
      {
        name: "description",
        content:
          "Host a badminton game in Bhopal: pick singles or doubles, set the time, area, skill level and cost per player.",
      },
      { property: "og:title", content: "Create a badminton match on Playr" },
      {
        property: "og:description",
        content: "Set up a game and let players near you fill the remaining spots.",
      },
    ],
  }),
  component: CreateMatchPage,
});

const formSchema = z.object({
  matchDate: z.string().min(10, "Pick a date"),
  startTime: z.string().min(4, "Pick a start time"),
  area: z
    .string()
    .trim()
    .min(2, "Enter the neighbourhood or area")
    .max(80, "Area must be under 80 characters"),
  venueName: z.string().trim().max(80, "Venue name must be under 80 characters"),
  city: z.string().trim().min(2, "Enter a city").max(60, "City must be under 60 characters"),
  note: z.string().trim().max(300, "Note must be under 300 characters"),
  costPerPlayer: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d{1,6}(\.\d{1,2})?$/.test(v) && Number(v) <= 100000),
      "Enter a valid amount (max ₹100000)",
    ),
});

function CreateMatchPage() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const create = useCreateMatch();

  const [format, setFormat] = useState<MatchFormat>("doubles");
  const [skillLevel, setSkillLevel] = useState<MatchSkill>("any");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [matchDate, setMatchDate] = useState(istToday());
  const [startTime, setStartTime] = useState("19:00");
  const [area, setArea] = useState("");
  const [venueName, setVenueName] = useState("");
  const [city, setCity] = useState(profile?.city ?? "Bhopal");
  const [note, setNote] = useState("");
  const [costPerPlayer, setCostPerPlayer] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const playersNeeded = matchFormats.find((f) => f.value === format)?.players ?? 4;

  const submit = () => {
    const parsed = formSchema.safeParse({
      matchDate,
      startTime,
      area,
      venueName,
      city,
      note,
      costPerPlayer,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      toast.error("Please fix the highlighted fields");
      return;
    }

    if (isPastSlot(parsed.data.matchDate, `${parsed.data.startTime}:00`)) {
      setErrors({ startTime: "Pick a time in the future" });
      toast.error("You can't create a match in the past");
      return;
    }

    setErrors({});
    create.mutate(
      {
        format,
        skillLevel,
        durationMinutes,
        matchDate: parsed.data.matchDate,
        startTime: `${parsed.data.startTime}:00`,
        area: parsed.data.area,
        venueName: parsed.data.venueName,
        city: parsed.data.city,
        note: parsed.data.note,
        costPerPlayer: parsed.data.costPerPlayer,
      },
      {
        onSuccess: (matchId: string) => {
          trackEvent("match_created", {
            matchId,
            props: {
              format,
              skill_level: skillLevel,
              duration_minutes: durationMinutes,
              players_needed: playersNeeded,
              has_cost: parsed.data.costPerPlayer.trim() !== "",
            },
          });
          toast.success(`Match created — you're in, ${playersNeeded - 1} spots to fill`);
          void navigate({ to: "/discover" });
        },
        onError: (error: Error) =>
          toast.error(error.message.replace(/^.*?:\s*/, "") || "Could not create the match"),
      },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label="Back"
          onClick={() => void navigate({ to: "/discover" })}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <SectionHeader title="Create match" subtitle="Host a badminton game" />
      </div>

      <Card className="gap-5 rounded-3xl border-border bg-card p-5 shadow-card">
        <div className="space-y-2">
          <Label>Sport</Label>
          <div className="flex items-center justify-between rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3">
            <span className="text-sm font-bold uppercase tracking-wide">🏸 Badminton</span>
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-transparent bg-surface text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
            >
              <Lock className="h-3 w-3" /> Locked
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">More sports are coming to Playr soon.</p>
        </div>

        <div className="space-y-2">
          <Label>Match format</Label>
          <div className="grid gap-2 sm:grid-cols-2">
            {matchFormats.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFormat(option.value)}
                className={cn(
                  "rounded-2xl border p-3 text-left transition-colors",
                  format === option.value
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface",
                )}
              >
                <p className="text-sm font-bold uppercase tracking-wide">{option.label}</p>
                <p className="text-xs text-muted-foreground">{option.hint}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="matchDate">Date</Label>
            <Input
              id="matchDate"
              type="date"
              min={istToday()}
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
            />
            {errors["matchDate"] ? (
              <p className="text-xs text-destructive">{errors["matchDate"]}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="startTime">Start time</Label>
            <Input
              id="startTime"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
            {errors["startTime"] ? (
              <p className="text-xs text-destructive">{errors["startTime"]}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Approximate duration</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {durationOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDurationMinutes(option.value)}
                className={cn(
                  "rounded-2xl border px-3 py-2 text-sm font-bold transition-colors",
                  durationMinutes === option.value
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="area">Neighbourhood / area</Label>
            <Input
              id="area"
              placeholder="e.g. Arera Colony"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
            {errors["area"] ? <p className="text-xs text-destructive">{errors["area"]}</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="venueName">Venue name (optional)</Label>
            <Input
              id="venueName"
              placeholder="e.g. Smash Arena"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
            />
            {errors["venueName"] ? (
              <p className="text-xs text-destructive">{errors["venueName"]}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
          {errors["city"] ? <p className="text-xs text-destructive">{errors["city"]}</p> : null}
        </div>

        <div className="space-y-2">
          <Label>Skill level</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {matchSkillOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setSkillLevel(option.value)}
                className={cn(
                  "rounded-2xl border px-3 py-2 text-sm font-bold transition-colors",
                  skillLevel === option.value
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Players required</Label>
          <div className="flex items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3">
            <span className="text-sm font-semibold">
              {playersNeeded} players ({format})
            </span>
            <span className="text-xs text-muted-foreground">
              You take 1 spot · {playersNeeded - 1} to fill
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="cost">Cost per player (optional)</Label>
            <Input
              id="cost"
              inputMode="decimal"
              placeholder="e.g. 150"
              value={costPerPlayer}
              onChange={(e) => setCostPerPlayer(e.target.value)}
            />
            {errors["costPerPlayer"] ? (
              <p className="text-xs text-destructive">{errors["costPerPlayer"]}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="note">Note (optional)</Label>
            <Textarea
              id="note"
              rows={3}
              maxLength={300}
              placeholder="Bring your own racquet, shuttles provided."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {errors["note"] ? <p className="text-xs text-destructive">{errors["note"]}</p> : null}
          </div>
        </div>

        <Button
          className="rounded-full font-bold"
          disabled={create.isPending}
          onClick={submit}
        >
          {create.isPending ? "Creating..." : "Create match"}
        </Button>
      </Card>
    </div>
  );
}
