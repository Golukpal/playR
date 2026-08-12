import { Link } from "@tanstack/react-router";
import { CalendarClock, MapPin, Minus, Users } from "lucide-react";

import { MatchStatusBadge } from "./match-status-badge";
import { PlayerAvatar } from "./player-avatar";
import { RatingChangePill } from "./rating-changes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dayLabel, matchState, timeLabel, type MatchWithMeta } from "@/lib/matches";
import { useMatchRatingChanges } from "@/lib/rating";
import { scoreLine, useMatchResult } from "@/lib/results";


/**
 * Card for a finished match: opponents, result, score and rating change.
 * Rating change stays empty until the rating system ships.
 */
export function CompletedMatchCard({
  match,
  currentUserId,
}: {
  match: MatchWithMeta;
  currentUserId?: string | undefined;
}) {
  const state = matchState(match);
  const opponents = match.participants.filter((p) => p.user_id !== currentUserId);
  const { data: result } = useMatchResult(match.id);
  const { data: ratingChanges = [] } = useMatchRatingChanges(match.id);
  const myChange = ratingChanges.find((c) => c.user_id === currentUserId);




  const mySide = !result || !currentUserId
    ? null
    : result.team_a.includes(currentUserId)
      ? "a"
      : result.team_b.includes(currentUserId)
        ? "b"
        : null;
  const myWin = mySide ? result!.winner_team === mySide : null;
  const submitterSide = result && result.team_a.includes(result.submitted_by) ? "a" : "b";
  const needsMyAction = Boolean(
    result && result.status === "pending" && mySide && mySide !== submitterSide,
  );


  return (
    <Card className="gap-0 overflow-hidden rounded-3xl border-border bg-card p-0 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface/40 px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" />
          {dayLabel(match.match_date)}, {timeLabel(match.start_time)}
        </span>
        <MatchStatusBadge state={state} />
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg leading-tight">🏸 Badminton · {match.format}</h3>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {match.venue_name ? `${match.venue_name}, ` : ""}
                {match.area} · {match.city}
              </span>
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            Opponents
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {opponents.length === 0 ? (
              <span className="text-sm text-muted-foreground">No other players joined</span>
            ) : (
              opponents.map((p) => (
                <Link
                  key={p.user_id}
                  to="/players/$playerId"
                  params={{ playerId: p.user_id }}
                  className="flex items-center gap-2 rounded-full bg-surface/60 py-1 pl-1 pr-3 transition-colors hover:bg-surface"
                >
                  <PlayerAvatar
                    player={{ name: p.name, initials: p.initials }}
                    size="sm"
                    avatarUrl={null}
                  />
                  <span className="text-xs font-semibold">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{p.rating}</span>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Stat label="Result">
            {result ? (
              myWin === null ? (
                "Recorded"
              ) : myWin ? (
                <span className="text-primary">Won</span>
              ) : (
                <span className="text-destructive">Lost</span>
              )
            ) : (
              <Pending />
            )}
          </Stat>
          <Stat label="Score">{result ? scoreLine(result.games) : <Pending />}</Stat>
          <Stat label="Rating">
            {myChange ? <RatingChangePill change={myChange.rating_change} /> : <Pending />}
          </Stat>

        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            {match.filled}/{match.players_needed} played
          </span>
          <Button
            variant={needsMyAction || !result ? "default" : "outline"}
            className="rounded-full font-bold"
            asChild
          >
            <Link to="/matches/$matchId" params={{ matchId: match.id }}>
              {needsMyAction ? "Confirm result" : result ? "Details" : "Record result"}
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Pending() {
  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      <Minus className="h-3.5 w-3.5" /> Pending
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface/60 p-3">
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold">{children}</p>
    </div>
  );
}
