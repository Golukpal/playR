import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarCheck, Compass, Trophy } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Playr — Find a badminton game in Bhopal" },
      {
        name: "description",
        content:
          "Playr helps badminton players in Bhopal find games, join matches and improve their skill rating. Create a free account and play this week.",
      },
      { property: "og:title", content: "Playr — Find a badminton game in Bhopal" },
      {
        property: "og:description",
        content: "Find a game. Find players. Play. Improve your rating.",
      },
    ],
  }),
  component: LandingPage,
});

const highlights = [
  {
    icon: Compass,
    title: "Discover games",
    text: "Browse open badminton matches near you across Bhopal.",
  },
  {
    icon: CalendarCheck,
    title: "Join in seconds",
    text: "Grab an open slot, meet the players and show up ready.",
  },
  {
    icon: Trophy,
    title: "Climb the ladder",
    text: "Every player starts at 1000 and rises on the city leaderboard.",
  },
];

function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      const stored = sessionStorage.getItem("playr:next");
      sessionStorage.removeItem("playr:next");
      navigate({ to: safeRedirect(stored), replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-gradient text-primary-foreground shadow-glow">
            <span className="font-display text-lg leading-none">P</span>
          </span>
          <span className="font-display text-2xl leading-none tracking-wide">Playr</span>
        </div>
        <Button variant="ghost" className="rounded-full font-bold" asChild>
          <Link to="/auth">Log in</Link>
        </Button>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-16">
        <section className="rounded-3xl border border-border bg-court p-6 shadow-card sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Badminton · Bhopal
          </p>
          <h1 className="mt-2 text-4xl leading-none sm:text-6xl">
            Find a game. Find players. Play.
          </h1>
          <p className="mt-4 max-w-lg text-sm text-muted-foreground sm:text-base">
            Playr connects badminton players across Bhopal. Create matches, join open
            games and track your skill rating as you play.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button className="flex-1 rounded-full font-bold sm:flex-none" asChild>
              <Link to="/auth">Create your free account</Link>
            </Button>
            <Button
              variant="secondary"
              className="flex-1 rounded-full font-bold sm:flex-none"
              asChild
            >
              <Link to="/auth">I already play on Playr</Link>
            </Button>
          </div>
        </section>

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          {highlights.map((item) => (
            <Card
              key={item.title}
              className="gap-2 rounded-3xl border-border bg-card p-5 shadow-card"
            >
              <item.icon className="h-6 w-6 text-primary" />
              <h2 className="text-xl leading-none">{item.title}</h2>
              <p className="text-sm text-muted-foreground">{item.text}</p>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
