import { Link } from "@tanstack/react-router";
import { Clock, IndianRupee, MapPin, Users } from "lucide-react";

import { MatchActions } from "./match-actions";
import { MatchStatusBadge } from "./match-status-badge";
import { PlayerAvatar } from "./player-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  costLabel,
  dayLabel,
  isPastSlot,
  matchState,
  timeLabel,
  type MatchWithMeta,
} from "@/lib/matches";

const skillStyles: Record<string, string> = {
  beginner: "bg-info/15 text-info",
  intermediate: "bg-primary/15 text-primary",
  advanced: "bg-warning/15 text-warning",
  any: "bg-muted/40 text-muted-foreground",
};

export function LiveMatchCard({
  match,
  currentUserId,
}: {
  match: MatchWithMeta;
  currentUserId?: string | undefined;
}) {
  const me = match.participants.find((p) => p.user_id === currentUserId);
  const isHost = Boolean(me?.is_host);
  const cost = costLabel(match.cost_per_player);
  const skillLabel = match.skill_level === "any" ? "Any level" : match.skill_level;
  const state = matchState(match);

  return (
    <Card className="gap-0 overflow-hidden rounded-3xl border-border bg-card p-0 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface/40 px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
          <Clock className="h-3.5 w-3.5" />
          {dayLabel(match.match_date)}, {timeLabel(match.start_time)}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <Badge
            variant="outline"
            className="rounded-full border-border bg-background/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            {match.format}
          </Badge>
          <MatchStatusBadge state={state} />
        </span>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg leading-tight">🏸 Badminton</h3>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {match.venue_name ? `${match.venue_name}, ` : ""}
                {match.area} · {match.city}
              </span>
            </p>
          </div>
          <Badge
            variant="outline"
            className={`shrink-0 rounded-full border-transparent px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              skillStyles[match.skill_level] ?? skillStyles["any"]
            }`}
          >
            {skillLabel}
          </Badge>
        </div>

        {match.note ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{match.note}</p>
        ) : null}

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {match.host ? (
              <PlayerAvatar
                player={{ name: match.host.name, initials: match.host.initials }}
                size="sm"
              />
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{match.host?.name ?? "Host"}</p>
              <p className="text-xs text-muted-foreground">
                {isHost ? "You host" : "Host"} · {match.host?.rating ?? 1000} pts
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              {match.filled}/{match.players_needed} players
            </span>
            {cost ? (
              <span className="flex items-center gap-0.5 text-xs font-bold">
                {cost === "Free" ? (
                  "Free"
                ) : (
                  <>
                    <IndianRupee className="h-3 w-3" />
                    {cost.replace("₹", "")}
                  </>
                )}
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <MatchActions match={match} currentUserId={currentUserId} size="compact" />
          <Button variant="outline" className="rounded-full font-bold" asChild>
            <Link to="/matches/$matchId" params={{ matchId: match.id }}>
              Details
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}
