import type { ReactNode } from "react";
import { Flame, MapPin, TrendingUp, Trophy } from "lucide-react";

import { AchievementGrid } from "@/components/playr/achievements";
import { PlayerAvatar } from "@/components/playr/player-avatar";
import { PlayerStatsSection } from "@/components/playr/player-stats";
import { RatingDisplay } from "@/components/playr/rating-display";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState } from "@/components/playr/states";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { initialsFrom, playFrequencies } from "@/lib/auth";
import {
  achievementsFor,
  streakLabel,
  tierFromLevel,
  useAvatarUrl,
  useRankings,
  type PublicPlayer,
} from "@/lib/player";

export function PlayerProfileView({
  player,
  actions,
}: {
  player: PublicPlayer;
  actions?: ReactNode;
}) {
  const { data: avatarUrl } = useAvatarUrl(player.avatar_url);
  const { data: rankings } = useRankings(player.id, player.city);
  const stats = player.stats;

  const rating = stats?.rating ?? 0;
  const areas =
    stats?.preferred_areas && stats.preferred_areas.length > 0
      ? stats.preferred_areas
      : stats?.preferred_area
        ? [stats.preferred_area]
        : [];
  const frequency = playFrequencies.find((f) => f.value === stats?.play_frequency)?.label;

  return (
    <div className="space-y-6">
      <Card className="gap-5 overflow-hidden bg-court-lines p-5 sm:p-6">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <PlayerAvatar
            player={{ name: player.full_name, initials: initialsFrom(player.full_name) }}
            size="xl"
            avatarUrl={avatarUrl}
          />
          <div className="min-w-0">
            <h1 className="truncate text-3xl leading-none sm:text-4xl">
              {player.full_name || "Player"}
            </h1>
            <p className="mt-1.5 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate capitalize">{player.city}</span>
            </p>
            <div className="mt-2">
              <RatingDisplay rating={rating} tier={tierFromLevel(stats?.skill_level)} size="md" />
            </div>
          </div>
        </div>

        {player.bio ? <p className="text-sm text-muted-foreground">{player.bio}</p> : null}

        <div className="flex flex-wrap gap-2">
          <Badge
            variant="outline"
            className="gap-1 rounded-full border-transparent bg-primary/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary"
          >
            <Trophy className="h-3.5 w-3.5" />
            {rankings?.cityRank
              ? `#${rankings.cityRank} in ${player.city}`
              : "Unranked in city"}
          </Badge>
          {rankings?.globalRank ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-transparent bg-accent/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-accent"
            >
              <TrendingUp className="h-3.5 w-3.5" />#{rankings.globalRank} overall
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className="gap-1 rounded-full border-transparent bg-warning/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-warning"
          >
            <Flame className="h-3.5 w-3.5" />
            {streakLabel(stats?.current_streak ?? 0)}
          </Badge>
        </div>

        {actions ? <div className="flex flex-wrap gap-2 sm:gap-3">{actions}</div> : null}
      </Card>

      <section>
        <SectionHeader title="Statistics" subtitle="Confirmed badminton results" />
        <PlayerStatsSection userId={player.id} />

      </section>

      <section>
        <SectionHeader title="Playing style" subtitle="Where and how often they play" />
        <Card className="gap-4 p-5">
          <div>
            <p className="text-eyebrow">
              Preferred areas
            </p>
            {areas.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {areas.map((area) => (
                  <Badge
                    key={area}
                    variant="outline"
                    className="border-border bg-surface px-3 py-1 text-xs font-semibold normal-case tracking-normal"
                  >
                    {area}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Not set yet</p>
            )}
          </div>
          <div>
            <p className="text-eyebrow">
              Plays
            </p>
            <p className="mt-1 text-sm">{frequency ?? "Not set yet"}</p>
          </div>
        </Card>
      </section>

      <section>
        <SectionHeader title="Recent matches" subtitle="Latest confirmed results" />
        <EmptyState
          title="No matches yet"
          description="Once matches are played and results are confirmed, they show up here."
        />
      </section>

      <section>
        <SectionHeader title="Achievements" subtitle="Badges earned on the court" />
        <AchievementGrid achievements={achievementsFor(stats)} />
      </section>
    </div>
  );
}
