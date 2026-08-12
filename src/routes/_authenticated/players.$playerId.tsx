import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { PlayerProfileView } from "@/components/playr/player-profile-view";
import { EmptyState, ProfileSkeleton } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { useTrackView } from "@/lib/analytics";
import { usePublicPlayer } from "@/lib/player";

export const Route = createFileRoute("/_authenticated/players/$playerId")({
  head: () => ({
    meta: [
      { title: "Player profile — Playr badminton" },
      {
        name: "description",
        content:
          "View a Playr badminton player's rating, skill level, match record, streak and achievements.",
      },
      { property: "og:title", content: "Player profile — Playr badminton" },
      {
        property: "og:description",
        content: "Rating, win rate and recent form for badminton players on Playr.",
      },
    ],
  }),
  component: PublicPlayerPage,
});

function PublicPlayerPage() {
  const { playerId } = Route.useParams();
  const navigate = useNavigate();
  const { data: player, isPending, isError } = usePublicPlayer(playerId);

  useTrackView("profile_viewed", {
    key: playerId,
    enabled: Boolean(player),
    props: { own_profile: false },
  });

  if (isPending) return <ProfileSkeleton />;

  if (isError || !player) {
    return (
      <EmptyState
        title="Player not found"
        description="This player profile doesn't exist or is no longer available."
        action={
          <Button
            variant="secondary"
            className="rounded-full"
            onClick={() => void navigate({ to: "/leaderboard" })}
          >
            Back to leaderboard
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <Button
        variant="ghost"
        className="rounded-full px-3 font-bold"
        onClick={() => void navigate({ to: "/leaderboard" })}
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>
      <PlayerProfileView player={player} />
    </div>
  );
}
