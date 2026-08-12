import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarClock,
  IndianRupee,
  MapPin,
  Timer,
  Users,
} from "lucide-react";

import { MatchActions } from "@/components/playr/match-actions";
import { MatchStatusBadge } from "@/components/playr/match-status-badge";
import { PlayerAvatar } from "@/components/playr/player-avatar";
import { ResultPanel } from "@/components/playr/result-panel";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState, ErrorState, MatchListSkeleton } from "@/components/playr/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useTrackView } from "@/lib/analytics";
import { useCurrentUser } from "@/lib/auth";
import {
  costLabel,
  dayLabel,
  isPastSlot,
  isFinishedMatch,
  matchState,
  timeLabel,
  useMatch,
} from "@/lib/matches";

export const Route = createFileRoute("/_authenticated/matches/$matchId")({
  head: () => ({
    meta: [
      { title: "Match details — Playr badminton in Bhopal" },
      {
        name: "description",
        content:
          "See full match details: venue, timing, skill level, participants and their ratings, remaining spots and host notes.",
      },
      { property: "og:title", content: "Badminton match details — Playr" },
      {
        property: "og:description",
        content: "Participants, ratings, remaining spots and host notes for this badminton match.",
      },
    ],
  }),
  component: MatchDetailsPage,
});

function MatchDetailsPage() {
  const { matchId } = Route.useParams();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { data: match, isPending, isError, refetch } = useMatch(matchId);

  useTrackView("match_viewed", { matchId, enabled: Boolean(match) });

  if (isPending) return <MatchListSkeleton count={1} />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!match) {
    return (
      <EmptyState
        title="Match not found"
        description="This game may have been cancelled or removed by the host."
        action={
          <Button asChild>
            <Link to="/discover">Back to Discover</Link>
          </Button>
        }
      />
    );
  }

  const cost = costLabel(match.cost_per_player);
  const state = matchState(match);
  const finished = isFinishedMatch(match);

  return (
    <div className="space-y-5">
      <Button
        variant="ghost"
        className="-ml-2"
        onClick={() => void navigate({ to: "/discover" })}
      >
        <ArrowLeft className="h-4 w-4" /> Discover
      </Button>

      <Card className="gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl leading-none">🏸 Badminton</h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" />
              {match.venue_name ? `${match.venue_name}, ` : ""}
              {match.area} · {match.city}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>
              {match.format}
            </Badge>
            <Badge
              variant="outline"
              className="border-border text-muted-foreground"
            >
              {match.skill_level === "any" ? "Any level" : match.skill_level}
            </Badge>
            <MatchStatusBadge state={state} />
          </div>
        </div>

        <Separator className="bg-border" />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact icon={CalendarClock} label="When">
            {dayLabel(match.match_date)}, {timeLabel(match.start_time)}
          </Fact>
          <Fact icon={Timer} label="Duration">
            {match.duration_minutes} min
          </Fact>
          <Fact icon={Users} label="Spots left">
            {match.spotsLeft} of {match.players_needed}
          </Fact>
          <Fact icon={IndianRupee} label="Cost">
            {cost ?? "Not set"}
          </Fact>
        </div>

        {match.note ? (
          <div className="rounded-2xl bg-surface/60 p-4">
            <p className="text-eyebrow">
              Host notes
            </p>
            <p className="mt-1 text-sm">{match.note}</p>
          </div>
        ) : null}

        {match.status === "cancelled" ? (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
            This match was cancelled by the host.
          </div>
        ) : null}

        {finished ? (
          <ResultPanel match={match} currentUserId={user?.id} />
        ) : (
          <MatchActions match={match} currentUserId={user?.id} />
        )}
      </Card>

      <div>
        <SectionHeader
          title="Participants"
          subtitle={`${match.filled}/${match.players_needed} players confirmed`}
        />
        <div className="space-y-2">
          {match.participants.map((p) => (
            <Link
              key={p.user_id}
              to="/players/$playerId"
              params={{ playerId: p.user_id }}
              aria-label={`View ${p.name}'s profile`}
              className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-surface/60"
            >
              <PlayerAvatar
                player={{ name: p.name, initials: p.initials }}
                size="sm"
                avatarUrl={null}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{p.name}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {p.is_host ? "Host · " : ""}
                  {p.skill_level}
                </p>
              </div>
              <span className="ml-auto font-display text-xl leading-none text-primary">
                {p.rating}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}


function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-surface/60 p-3">
      <p className="text-eyebrow flex items-center gap-1">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 text-sm font-semibold capitalize">{children}</p>
    </div>
  );
}
