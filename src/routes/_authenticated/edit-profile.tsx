import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Camera, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PlayerAvatar } from "@/components/playr/player-avatar";
import { ProfileSkeleton } from "@/components/playr/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { initialsFrom, skillLevels, useCurrentUser, type SkillLevel } from "@/lib/auth";
import { useAvatarUrl, usePublicPlayer } from "@/lib/player";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/edit-profile")({
  head: () => ({
    meta: [
      { title: "Edit your Playr player profile" },
      {
        name: "description",
        content:
          "Update your name, photo, city, badminton level, preferred playing areas and bio on Playr.",
      },
      { property: "og:title", content: "Edit your Playr player profile" },
      {
        property: "og:description",
        content: "Keep your badminton profile fresh so players can find you.",
      },
    ],
  }),
  component: EditProfilePage,
});

function EditProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: player, isPending } = usePublicPlayer(user?.id);
  const { data: existingAvatar } = useAvatarUrl(player?.avatar_url);

  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [bio, setBio] = useState("");
  const [skill, setSkill] = useState<SkillLevel>("beginner");
  const [areas, setAreas] = useState<string[]>([]);
  const [areaDraft, setAreaDraft] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!player) return;
    setFullName(player.full_name ?? "");
    setCity(player.city ?? "");
    setBio(player.bio ?? "");
    setSkill((player.stats?.skill_level ?? "beginner") as SkillLevel);
    setAreas(
      player.stats?.preferred_areas?.length
        ? player.stats.preferred_areas
        : player.stats?.preferred_area
          ? [player.stats.preferred_area]
          : [],
    );
  }, [player]);

  const addArea = () => {
    const value = areaDraft.trim();
    if (value.length < 2 || areas.includes(value) || areas.length >= 5) {
      setAreaDraft("");
      return;
    }
    setAreas([...areas, value]);
    setAreaDraft("");
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Your session expired. Please log in again.");
      if (fullName.trim().length < 2) throw new Error("Please enter your full name");
      if (city.trim().length < 2) throw new Error("Please enter your city");

      let avatarPath = player?.avatar_url ?? null;
      if (photo) {
        const ext = photo.name.split(".").pop()?.toLowerCase() ?? "jpg";
        const path = `${user.id}/avatar-${Date.now()}.${ext}`;
        const upload = await supabase.storage
          .from("player-photos")
          .upload(path, photo, { upsert: true });
        if (upload.error) throw upload.error;
        avatarPath = path;
      }

      const profileUpdate = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          city: city.trim(),
          bio: bio.trim() ? bio.trim() : null,
          avatar_url: avatarPath,
        })
        .eq("id", user.id);
      if (profileUpdate.error) throw profileUpdate.error;

      const sportUpdate = await supabase
        .from("player_sport_profiles")
        .update({
          skill_level: skill,
          preferred_areas: areas,
          preferred_area: areas[0] ?? null,
        })
        .eq("user_id", user.id);
      if (sportUpdate.error) throw sportUpdate.error;
    },
    onSuccess: async () => {
      trackEvent("profile_completed", {
        props: {
          skill_level: skill,
          has_photo: Boolean(photo) || Boolean(player?.avatar_url),
          has_bio: bio.trim() !== "",
          preferred_areas: areas.length,
        },
      });
      await queryClient.invalidateQueries();
      toast.success("Profile updated");
      void navigate({ to: "/profile" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (isPending || !player) return <ProfileSkeleton />;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => void navigate({ to: "/profile" })}
          aria-label="Back to profile"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-3xl leading-none">Edit profile</h1>
      </div>

      <Card className="gap-5 rounded-3xl border-border bg-card p-5 shadow-card">
        <div className="flex items-center gap-4">
          <PlayerAvatar
            player={{ name: fullName || "Player", initials: initialsFrom(fullName) }}
            size="xl"
            avatarUrl={photoPreview ?? existingAvatar}
          />
          <div>
            <Label
              htmlFor="photo"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-bold"
            >
              <Camera className="h-4 w-4" /> Change photo
            </Label>
            <Input
              id="photo"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setPhoto(file);
                setPhotoPreview(file ? URL.createObjectURL(file) : null);
              }}
            />
            <p className="mt-2 text-xs text-muted-foreground">JPG or PNG, up to 5MB</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName">Full name</Label>
            <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">City</Label>
            <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Playing level</Label>
          <div className="grid gap-2 sm:grid-cols-3">
            {skillLevels.map((level) => (
              <button
                key={level.value}
                type="button"
                onClick={() => setSkill(level.value)}
                className={cn(
                  "rounded-2xl border p-3 text-left transition-colors",
                  skill === level.value
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface",
                )}
              >
                <p className="text-sm font-bold uppercase tracking-wide">{level.label}</p>
                <p className="text-xs text-muted-foreground">{level.hint}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="area">Preferred playing areas</Label>
          <div className="flex gap-2">
            <Input
              id="area"
              value={areaDraft}
              placeholder="e.g. Arera Colony"
              onChange={(e) => setAreaDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addArea();
                }
              }}
            />
            <Button type="button" variant="secondary" className="rounded-xl" onClick={addArea}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {areas.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {areas.map((area) => (
                <Badge
                  key={area}
                  variant="outline"
                  className="gap-1 rounded-full border-border bg-surface px-3 py-1 text-xs font-semibold"
                >
                  {area}
                  <button
                    type="button"
                    onClick={() => setAreas(areas.filter((a) => a !== area))}
                    aria-label={`Remove ${area}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="bio">Short bio</Label>
          <Textarea
            id="bio"
            value={bio}
            maxLength={200}
            rows={3}
            placeholder="Aggressive smasher, always up for evening doubles."
            onChange={(e) => setBio(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{bio.length}/200</p>
        </div>

        <Button
          className="rounded-full font-bold"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving..." : "Save changes"}
        </Button>
      </Card>
    </div>
  );
}
