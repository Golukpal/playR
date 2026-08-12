import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, Medal, Trophy } from "lucide-react";
import { useState } from "react";

import { PlayerAvatar } from "@/components/playr/player-avatar";
import { SkillBadge } from "@/components/playr/rating-display";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState, ErrorState, RowsSkeleton } from "@/components/playr/states";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTrackView } from "@/lib/analytics";
import { useCurrentUser, useProfile } from "@/lib/auth";
import {
  rankEntries,
  scopeEntries,
  useLeaderboardEntries,
  WIN_RATE_MIN_MATCHES,
  type LeaderboardMetric,
  type LeaderboardRow,
  type LeaderboardScope,
} from "@/lib/leaderboard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/leaderboard")({
  head: () => ({
    meta: [
      { title: "Badminton leaderboard — Playr" },
      {
        name: "description",
        content:
          "Rankings for Playr badminton players by skill rating, total wins and win rate, city-wide and globally.",
      },
      { property: "og:title", content: "Playr badminton leaderboard" },
      {
        property: "og:description",
        content: "Top badminton players ranked by rating, wins and win rate from confirmed results.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LeaderboardPage,
});

const metricLabels: Record<LeaderboardMetric, string> = {
  rating: "Rating",
  wins: "Wins",
  winRate: "Win rate",
};

function metricValue(row: LeaderboardRow, metric: LeaderboardMetric) {
  if (metric === "wins") return `${row.wins}`;
  if (metric === "winRate") return `${row.winRate}%`;
  return `${row.rating}`;
}

function LeaderboardPage() {
  const [metric, setMetric] = useState<LeaderboardMetric>("rating");
  const [scope, setScope] = useState<LeaderboardScope>("city");
  const { data: user } = useCurrentUser();
  const { data: profile } = useProfile();
  const { data: entries, isPending, isError, refetch } = useLeaderboardEntries();

  const city = profile?.city ?? undefined;

  useTrackView("leaderboard_viewed", { props: { scope, metric } });

  const rows = rankEntries(scopeEntries(entries ?? [], scope, city), metric);
  const me = rows.find((row) => row.id === user?.id);
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Leaderboard"
        subtitle={`Badminton · ${scope === "city" ? (city || "Your city") : "Everywhere"}`}
        className="capitalize"
      />

      <Tabs value={scope} onValueChange={(value) => setScope(value as LeaderboardScope)}>
        <TabsList className="w-full bg-card p-1">
          <TabsTrigger value="city" className="flex-1">
            {city || "My city"}
          </TabsTrigger>
          <TabsTrigger value="global" className="flex-1">
            Global
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Tabs value={metric} onValueChange={(value) => setMetric(value as LeaderboardMetric)}>
        <TabsList className="w-full bg-surface p-1">
          {(Object.keys(metricLabels) as LeaderboardMetric[]).map((key) => (
            <TabsTrigger key={key} value={key} className="flex-1 text-xs sm:text-sm">
              {metricLabels[key]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {metric === "winRate" ? (
        <p className="rounded-2xl bg-surface/60 px-4 py-2.5 text-xs text-muted-foreground">
          Minimum {WIN_RATE_MIN_MATCHES} confirmed matches to qualify for the win-rate board.
        </p>
      ) : null}

      <YourRank me={me} metric={metric} total={rows.length} />

      {isPending ? (
        <RowsSkeleton count={6} />
      ) : isError ? (
        <ErrorState description="We couldn't load the leaderboard right now." onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No ranked players yet"
          description={
            metric === "winRate"
              ? `Nobody has ${WIN_RATE_MIN_MATCHES} confirmed matches yet. Keep playing to claim the top spot.`
              : "Play and confirm a badminton match to appear on the leaderboard."
          }
        />
      ) : (
        <div className="space-y-4">
          {podium.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {podium.map((row) => (
                <PodiumCard
                  key={row.id}
                  row={row}
                  metric={metric}
                  isMe={row.id === user?.id}
                />
              ))}
            </div>
          ) : null}

          {rest.length > 0 ? (
            <Card className="gap-0 divide-y divide-border p-0">
              <div className="grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 pb-1 pt-3 text-eyebrow">
                <span>#</span>
                <span className="sr-only">Photo</span>
                <span>Player</span>
                <span className="text-right">{metricLabels[metric]}</span>
              </div>
              {rest.map((row) => (
                <LeaderboardRowItem
                  key={row.id}
                  row={row}
                  metric={metric}
                  isMe={row.id === user?.id}
                />
              ))}
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

function YourRank({
  me,
  metric,
  total,
}: {
  me: LeaderboardRow | undefined;
  metric: LeaderboardMetric;
  total: number;
}) {
  return (
    <Card className="sticky top-16 z-20 flex-row items-center justify-between gap-3 border-primary/30 bg-linear-to-r from-primary/20 to-card px-4 py-3 backdrop-blur">
      <div className="min-w-0">
        <p className="text-eyebrow text-primary">Your rank</p>
        <p className="font-display text-2xl leading-none">
          {me ? `#${me.rank}` : "Unranked"}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs text-muted-foreground">
          {me
            ? `${metricLabels[metric]} ${metricValue(me, metric)} · of ${total} players`
            : metric === "winRate"
              ? `Play ${WIN_RATE_MIN_MATCHES} matches to qualify`
              : "Confirm a result to get ranked"}
        </p>
      </div>
    </Card>
  );
}

const podiumStyles = [
  { ring: "ring-primary/60", badge: "bg-primary text-primary-foreground", icon: Crown },
  { ring: "ring-foreground/30", badge: "bg-surface text-foreground", icon: Medal },
  { ring: "ring-accent/40", badge: "bg-surface text-foreground", icon: Medal },
] as const;

const fallbackPodiumStyle = podiumStyles[2];

function PodiumCard({
  row,
  metric,
  isMe,
}: {
  row: LeaderboardRow;
  metric: LeaderboardMetric;
  isMe: boolean;
}) {
  const style = podiumStyles[row.rank - 1] ?? fallbackPodiumStyle;
  const Icon = style.icon;
  return (
    <Link
      to="/players/$playerId"
      params={{ playerId: row.id }}
      aria-label={`View ${row.name}'s profile`}
      className={cn(
        "card-interactive flex flex-col items-center gap-2 rounded-3xl border border-border bg-card px-2 py-4 text-center shadow-card",
        row.rank === 1 && "border-primary/40 bg-gradient-to-b from-primary/15 to-card",
        isMe && "ring-2 ring-primary",
      )}
    >
      <span
        className={cn(
          "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
          style.badge,
        )}
      >
        <Icon className="h-3 w-3" /> {row.rank}
      </span>
      <PlayerAvatar player={row} size="md" className={cn("ring-2", style.ring)} />
      <p className="w-full truncate text-xs font-bold">{isMe ? "You" : row.name}</p>
      <p className="font-display text-xl leading-none text-primary">
        {metricValue(row, metric)}
      </p>
      <p className="text-[10px] text-muted-foreground">
        {row.matches} {row.matches === 1 ? "match" : "matches"} · {row.winRate}%
      </p>
    </Link>
  );
}

function LeaderboardRowItem({
  row,
  metric,
  isMe,
}: {
  row: LeaderboardRow;
  metric: LeaderboardMetric;
  isMe: boolean;
}) {
  return (
    <Link
      to="/players/$playerId"
      params={{ playerId: row.id }}
      aria-label={`View ${row.name}'s profile`}
      className={cn(
        "grid min-h-14 grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-surface/60",
        isMe && "bg-primary/10",
      )}
    >
      <span className="font-display text-lg leading-none text-muted-foreground">{row.rank}</span>
      <PlayerAvatar player={row} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">
          {row.name}
          {isMe ? (
            <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
              You
            </span>
          ) : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {row.matches} {row.matches === 1 ? "match" : "matches"} · {row.winRate}% won
          {metric === "rating" ? "" : ` · ${row.rating} pts`}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-display text-lg leading-none">{metricValue(row, metric)}</span>
        <SkillBadge tier={row.tier} />
      </div>
    </Link>
  );
}
