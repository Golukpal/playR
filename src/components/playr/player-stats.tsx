import { Flame, TrendingDown, TrendingUp } from "lucide-react";

import { StatCard } from "@/components/playr/section";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRatingChange } from "@/lib/rating";
import { usePlayerStats, type PlayerStats } from "@/lib/stats";

function streak(count: number) {
  if (count <= 0) return "None";
  return `${count} win${count === 1 ? "" : "s"}`;
}

export function PlayerStatsGrid({ stats }: { stats: PlayerStats }) {
  const monthUp = stats.ratingChangeThisMonth > 0;
  const monthDown = stats.ratingChangeThisMonth < 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Matches" value={stats.totalMatches} />
        <StatCard label="Wins" value={stats.wins} />
        <StatCard label="Losses" value={stats.losses} />
        <StatCard label="Win rate" value={`${stats.winPercentage}%`} />
        <StatCard label="Rating" value={stats.currentRating} />
        <StatCard
          label="Peak / low"
          value={stats.highestRating}
          hint={`Lowest ${stats.lowestRating}`}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="gap-1 rounded-2xl border-border bg-card p-4 shadow-card">
          <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-warning" />
            Win streak
          </p>
          <p className="font-display text-3xl leading-none">{streak(stats.currentWinStreak)}</p>
          <p className="text-xs text-muted-foreground">
            Longest {streak(stats.longestWinStreak)}
          </p>
        </Card>
        <StatCard label="This week" value={stats.matchesThisWeek} hint="Matches played" />
        <StatCard label="This month" value={stats.matchesThisMonth} hint="Matches played" />
        <Card className="gap-1 rounded-2xl border-border bg-card p-4 shadow-card">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            Rating this month
          </p>
          <p
            className={`flex items-center gap-1 font-display text-3xl leading-none ${
              monthUp ? "text-primary" : monthDown ? "text-destructive" : ""
            }`}
          >
            {monthUp ? <TrendingUp className="h-5 w-5" /> : null}
            {monthDown ? <TrendingDown className="h-5 w-5" /> : null}
            {formatRatingChange(stats.ratingChangeThisMonth)}
          </p>
          <p className="text-xs text-muted-foreground">Confirmed results only</p>
        </Card>
      </div>
    </div>
  );
}

/** Statistics block that loads a player's confirmed-result history itself. */
export function PlayerStatsSection({ userId }: { userId: string }) {
  const { data: stats, isPending } = usePlayerStats(userId);

  if (isPending || !stats) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[86px] rounded-2xl" />
        ))}
      </div>
    );
  }

  return <PlayerStatsGrid stats={stats} />;
}
