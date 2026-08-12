import { Clock, MapPin, Users } from "lucide-react";

import { PlayerAvatar } from "./player-avatar";
import { SkillBadge } from "./rating-display";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Match } from "@/lib/mock-data";

export function MatchCard({ match }: { match: Match }) {
  const slotsLeft = match.slotsTotal - match.slotsFilled;

  return (
    <Card className="gap-0 overflow-hidden rounded-3xl border-border bg-card p-0 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface/40 px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
          <Clock className="h-3.5 w-3.5" />
          {match.day} · {match.time}
        </span>
        <Badge
          variant="outline"
          className="rounded-full border-border bg-background/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
        >
          {match.format}
        </Badge>
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg leading-tight">{match.title}</h3>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {match.venue}, {match.area}
              </span>
            </p>
          </div>
          <SkillBadge tier={match.skill} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <PlayerAvatar player={match.host} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{match.host.name}</p>
              <p className="text-xs text-muted-foreground">Host</p>
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            {match.slotsFilled}/{match.slotsTotal}
          </span>
        </div>

        <Button
          className="w-full rounded-full font-bold"
          disabled={match.status === "full" || match.status === "completed"}
          variant={match.status === "joined" ? "secondary" : "default"}
        >
          {match.status === "full"
            ? "Match full"
            : match.status === "completed"
              ? "Result pending"
              : match.status === "joined"
                ? "You're in"
                : `Join · ${slotsLeft} slot${slotsLeft === 1 ? "" : "s"} left`}
        </Button>
      </div>
    </Card>
  );
}
