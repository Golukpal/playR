import { createFileRoute, Link } from "@tanstack/react-router";
import { LogOut, Settings, Share2 } from "lucide-react";
import { toast } from "sonner";

import { PlayerProfileView } from "@/components/playr/player-profile-view";
import { ProfileSkeleton } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { useTrackView } from "@/lib/analytics";
import { useCurrentUser, useSignOut } from "@/lib/auth";
import { usePublicPlayer } from "@/lib/player";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your Playr profile & badminton stats" },
      {
        name: "description",
        content:
          "Your Playr profile: badminton skill rating, matches played, win rate, streaks and achievements.",
      },
      { property: "og:title", content: "Your Playr profile & badminton stats" },
      {
        property: "og:description",
        content: "Skill rating, match history and stats for badminton players in Bhopal.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { data: user } = useCurrentUser();
  const { data: player, isPending } = usePublicPlayer(user?.id);
  const signOut = useSignOut();

  useTrackView("profile_viewed", { key: "self", props: { own_profile: true } });

  if (isPending || !player) return <ProfileSkeleton />;

  const shareProfile = async () => {
    const url = `${window.location.origin}/players/${player.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Profile link copied");
    } catch {
      toast.error("Could not copy the link");
    }
  };

  return (
    <PlayerProfileView
      player={player}
      actions={
        <>
          <Button className="flex-1 sm:flex-none" asChild>
            <Link to="/edit-profile">
              <Settings className="h-4 w-4" /> Edit profile
            </Link>
          </Button>
          <Button
            variant="secondary"
            className="flex-1 sm:flex-none"
            onClick={() => void shareProfile()}
          >
            <Share2 className="h-4 w-4" /> Share
          </Button>
          <Button
            variant="ghost"
            className="flex-1 sm:flex-none"
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </>
      }
    />
  );
}
