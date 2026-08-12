import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Flame, Plus, Search, Trophy } from "lucide-react";

import { CompletedMatchCard } from "@/components/playr/completed-match-card";
import { LiveMatchCard } from "@/components/playr/live-match-card";
import { PlayerAvatar } from "@/components/playr/player-avatar";
import { RatingChangePill } from "@/components/playr/rating-changes";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { initialsFrom, useCurrentUser, useProfile } from "@/lib/auth";
import {
  isFinishedMatch,
  matchState,
  useMatchFeed,
  useMyMatches,
} from "@/lib/matches";
import { rankEntries, scopeEntries, useLeaderboardEntries } from "@/lib/leaderboard";
import { useRankings } from "@/lib/player";
import { useRatingHistory } from "@/lib/rating";
import { usePlayerStats } from "@/lib/stats";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Playr — Find a badminton game in Bhopal" },
      {
        name: "description",
        content:
          "Playr helps badminton players in Bhopal find games, join matches, and improve their skill rating.",
      },
      { property: "og:title", content: "Playr — Find a badminton game in Bhopal" },
      {
        property: "og:description",
        content: "Find a game. Find players. Play. Improve your rating.",
      },
    ],
  }),
  component: HomePage,
});

/** Greeting that follows the player's local clock. */
function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function HomePage() {
  const { data: user } = useCurrentUser();
  const { data: profile } = useProfile();
  const { data: stats } = usePlayerStats(user?.id);
  const { data: rankings } = useRankings(user?.id, profile?.city);
  const { data: history = [] } = useRatingHistory(user?.id, 5);
  const { data: myMatches = [], isLoading: myLoading } = useMyMatches();
  const { data: feed = [], isLoading: feedLoading } = useMatchFeed();
  const { data: entries = [] } = useLeaderboardEntries();

  const firstName = (profile?.full_name ?? "").trim().split(" ")[0] || "player";
  const rating = stats?.currentRating ?? 1000;
  const streak = stats?.currentWinStreak ?? 0;

  const nextMatch = myMatches
    .filter((match) => {
      const state = matchState(match);
      return state === "open" || state === "full";
    })
    .find(() => true);

  const lastCompleted = myMatches
    .filter((match) => isFinishedMatch(match) && match.status !== "cancelled")
    .slice()
    .reverse()
    .find(() => true);

  const latestChange = history[0];

  const nearby = feed.filter((match) => match.id !== nextMatch?.id).slice(0, 3);

  const board = rankEntries(scopeEntries(entries, "city", profile?.city), "rating");
  const myIndex = board.findIndex((row) => row.id === user?.id);
  const window =
    myIndex === -1
      ? board.slice(0, 3)
      : board.slice(Math.max(0, myIndex - 1), Math.max(0, myIndex - 1) + 3);

  return (
    <div className="space-y-8">
      {/* Greeting + rating snapshot */}
      <Card className="gap-5 overflow-hidden bg-court-lines p-5 sm:p-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">
              Badminton · {profile?.city ?? "Bhopal"}
            </p>
            <h1 className="mt-1 truncate text-3xl leading-none sm:text-4xl">
              {greeting()}, {firstName} 👋
            </h1>
          </div>
          <PlayerAvatar
            player={{
              name: profile?.full_name ?? "Playr player",
              initials: initialsFrom(profile?.full_name),
            }}
            size="lg"
            className="hidden sm:block"
          />
        </div>

        <div className="grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-background/40 py-3">
          <div className="px-3 text-center">
            <p className="text-eyebrow">
              Rating
            </p>
            <p className="font-display text-3xl leading-none text-primary">{rating}</p>
          </div>
          <div className="px-3 text-center">
            <p className="text-eyebrow">
              City rank
            </p>
            <p className="font-display text-3xl leading-none">
              {rankings?.cityRank ? `#${rankings.cityRank}` : "—"}
            </p>
          </div>
          <div className="px-3 text-center">
            <p className="text-eyebrow">
              Streak
            </p>
            <p className="font-display flex items-center justify-center gap-1 text-3xl leading-none">
              {streak > 0 ? <Flame className="h-5 w-5 text-warning" /> : null}
              {streak}
            </p>
          </div>
        </div>

        {/* One-tap actions */}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button size="xl" variant="hero" className="w-full" asChild>
            <Link to="/discover">
              <Search className="h-5 w-5" /> Find a Game
            </Link>
          </Button>
          <Button size="lg" variant="secondary" className="w-full" asChild>
            <Link to="/create-match">
              <Plus className="h-4 w-4" /> Create Game
            </Link>
          </Button>
        </div>
      </Card>

      {/* Upcoming game */}
      <section>
        <SectionHeader
          title="Your next game"
          subtitle="Be there 10 minutes early"
          action={
            <Button variant="ghost" className="text-primary" asChild>
              <Link to="/my-games">My games</Link>
            </Button>
          }
        />
        {myLoading ? (
          <Skeleton className="h-44 rounded-3xl" />
        ) : nextMatch ? (
          <LiveMatchCard match={nextMatch} currentUserId={user?.id} />
        ) : (
          <EmptyState
            title="No game lined up"
            description="Join an open match nearby or host your own — it takes a minute."
            action={
              <Button asChild>
                <Link to="/discover">Find a Game</Link>
              </Button>
            }
          />
        )}
      </section>

      {/* Nearby games */}
      <section>
        <SectionHeader
          title="Games near you"
          subtitle={`Open matches in ${profile?.city ?? "Bhopal"}`}
          action={
            <Button variant="ghost" className="text-primary" asChild>
              <Link to="/discover">See all</Link>
            </Button>
          }
        />
        {feedLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-44 rounded-3xl" />
            <Skeleton className="h-44 rounded-3xl" />
          </div>
        ) : nearby.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {nearby.map((match) => (
              <LiveMatchCard key={match.id} match={match} currentUserId={user?.id} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No open games right now"
            description="Be the first to put a slot up — players in your area will join."
            action={
              <Button asChild>
                <Link to="/create-match">Create Game</Link>
              </Button>
            }
          />
        )}
      </section>

      {/* Recent performance */}
      <section>
        <SectionHeader title="Recent performance" subtitle="Your last confirmed result" />
        {latestChange ? (
          <div className="space-y-3">
            <Card className="gap-0 p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-eyebrow">
                    Latest rating change
                  </p>
                  <p className="font-display mt-1 text-2xl leading-none">
                    {latestChange.previous_rating} → {latestChange.new_rating}{" "}
                    <span className="text-xl">
                      <RatingChangePill change={latestChange.rating_change} />
                    </span>
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider",
                    latestChange.outcome === "win"
                      ? "bg-primary/15 text-primary"
                      : "bg-destructive/15 text-destructive",
                  )}
                >
                  {latestChange.outcome === "win" ? "Won" : "Lost"}
                </span>
              </div>
            </Card>
            {lastCompleted ? (
              <CompletedMatchCard match={lastCompleted} currentUserId={user?.id} />
            ) : null}
          </div>
        ) : (
          <EmptyState
            title="No confirmed results yet"
            description="Play a game and record the score — your rating moves as soon as your opponent confirms."
          />
        )}
      </section>

      {/* Leaderboard preview */}
      <section>
        <SectionHeader
          title="Leaderboard"
          subtitle={
            myIndex === -1
              ? `Top players in ${profile?.city ?? "Bhopal"}`
              : `Your rank: #${board[myIndex]!.rank}`
          }
          action={
            <Button variant="ghost" className="text-primary" asChild>
              <Link to="/leaderboard">
                Full board <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          }
        />
        <Card className="gap-0 divide-y divide-border p-0">
          {window.length === 0 ? (
            <div className="flex items-center gap-3 p-5 text-sm text-muted-foreground">
              <Trophy className="h-4 w-4 text-primary" /> Rankings appear once players
              have confirmed results.
            </div>
          ) : (
            window.map((row) => {
              const isMe = row.id === user?.id;
              return (
                <Link
                  key={row.id}
                  to="/players/$playerId"
                  params={{ playerId: row.id }}
                  aria-label={`View ${row.name}'s profile`}
                  className={cn(
                    "grid min-h-14 grid-cols-[2.5rem_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-surface/60",
                    isMe && "bg-primary/10",
                  )}
                >
                  <span className="font-display text-xl leading-none text-muted-foreground">
                    #{row.rank}
                  </span>
                  <PlayerAvatar
                    player={{ name: row.name, initials: row.initials }}
                    size="sm"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {isMe ? "You" : row.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {row.matches} matches · {row.winRate}% wins
                    </span>
                  </span>
                  <span className="font-display text-xl leading-none text-primary">
                    {row.rating}
                  </span>
                </Link>
              );
            })
          )}
        </Card>
      </section>
    </div>
  );
}
