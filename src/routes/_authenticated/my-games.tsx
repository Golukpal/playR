import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarPlus } from "lucide-react";

import { CompletedMatchCard } from "@/components/playr/completed-match-card";
import { LiveMatchCard } from "@/components/playr/live-match-card";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState, ErrorState, MatchListSkeleton } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/lib/auth";
import { isFinishedMatch, useMyMatches } from "@/lib/matches";

export const Route = createFileRoute("/_authenticated/my-games")({
  head: () => ({
    meta: [
      { title: "My badminton games — Playr" },
      {
        name: "description",
        content:
          "Track the badminton matches you host and join in Bhopal: upcoming games, completed games and the matches you created.",
      },
      { property: "og:title", content: "My badminton games" },
      {
        property: "og:description",
        content: "Upcoming games, completed games with results, and the matches you host.",
      },
    ],
  }),
  component: MyGamesPage,
});

function MyGamesPage() {
  const { data: user } = useCurrentUser();
  const { data: matches, isPending, isError, refetch } = useMyMatches();

  const all = matches ?? [];
  const upcoming = all.filter((m) => !isFinishedMatch(m) && m.status !== "cancelled");
  const completed = all.filter((m) => isFinishedMatch(m));
  const hosted = all.filter((m) => m.host_id === user?.id);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="My Games"
        subtitle="Matches you host or joined"
        action={
          <Button className="rounded-full font-bold" asChild>
            <Link to="/create-match">
              <CalendarPlus className="h-4 w-4" /> Create
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue="upcoming">
        <TabsList className="w-full rounded-full bg-card p-1">
          <TabsTrigger value="upcoming" className="flex-1 rounded-full">
            Upcoming
          </TabsTrigger>
          <TabsTrigger value="completed" className="flex-1 rounded-full">
            Completed
          </TabsTrigger>
          <TabsTrigger value="hosted" className="flex-1 rounded-full">
            Created by me
          </TabsTrigger>
        </TabsList>

        {isPending ? (
          <div className="mt-4">
            <MatchListSkeleton count={2} />
          </div>
        ) : isError ? (
          <div className="mt-4">
            <ErrorState onRetry={() => void refetch()} />
          </div>
        ) : (
          <>
            <TabsContent value="upcoming" className="mt-4 grid gap-3 sm:grid-cols-2">
              {upcoming.length === 0 ? (
                <div className="sm:col-span-2">
                  <EmptyState
                    title="No upcoming games"
                    description="Join an open game in Bhopal or host your own and invite players."
                    action={
                      <Button className="rounded-full font-bold" asChild>
                        <Link to="/discover">Find a game</Link>
                      </Button>
                    }
                  />
                </div>
              ) : (
                upcoming.map((match) => (
                  <LiveMatchCard key={match.id} match={match} currentUserId={user?.id} />
                ))
              )}
            </TabsContent>

            <TabsContent value="completed" className="mt-4 grid gap-3 sm:grid-cols-2">
              {completed.length === 0 ? (
                <div className="sm:col-span-2">
                  <EmptyState
                    title="No completed games yet"
                    description="Once you finish playing, your matches show up here with opponents, score and rating change."
                    action={
                      <Button variant="secondary" className="rounded-full font-bold" asChild>
                        <Link to="/discover">Find a game</Link>
                      </Button>
                    }
                  />
                </div>
              ) : (
                completed.map((match) => (
                  <CompletedMatchCard key={match.id} match={match} currentUserId={user?.id} />
                ))
              )}
            </TabsContent>

            <TabsContent value="hosted" className="mt-4 grid gap-3 sm:grid-cols-2">
              {hosted.length === 0 ? (
                <div className="sm:col-span-2">
                  <EmptyState
                    title="You haven't hosted a game yet"
                    description="Create a badminton match, pick your area and time, and players can join your game."
                    action={
                      <Button className="rounded-full font-bold" asChild>
                        <Link to="/create-match">Create a game</Link>
                      </Button>
                    }
                  />
                </div>
              ) : (
                hosted.map((match) =>
                  isFinishedMatch(match) ? (
                    <CompletedMatchCard key={match.id} match={match} currentUserId={user?.id} />
                  ) : (
                    <LiveMatchCard key={match.id} match={match} currentUserId={user?.id} />
                  ),
                )
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
