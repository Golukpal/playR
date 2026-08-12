import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowLeft, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { SectionHeader, StatCard } from "@/components/playr/section";
import { EmptyState, ErrorState, StatGridSkeleton } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  analyticsEventLabels,
  metricWindows,
  useIsAdmin,
  useProductMetrics,
  type AnalyticsEvent,
} from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Playr product metrics — internal" },
      {
        name: "description",
        content:
          "Internal Playr dashboard: users, active players, matches created and joined, completed matches, confirmation and dispute rates.",
      },
      { property: "og:title", content: "Playr product metrics — internal" },
      {
        property: "og:description",
        content: "Internal analytics for the Playr badminton MVP.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminAnalyticsPage,
});

function percent(value: number | null) {
  return value === null || value === undefined ? "—" : `${value}%`;
}

function AdminAnalyticsPage() {
  const [days, setDays] = useState<number>(30);
  const { data: isAdmin, isPending: checkingRole } = useIsAdmin();
  const metrics = useProductMetrics(days, isAdmin === true);

  if (checkingRole) return <StatGridSkeleton count={9} />;

  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Admins only"
        description="This internal dashboard is limited to Playr team accounts."
        action={
          <Button variant="secondary" asChild>
            <Link to="/home">
              <ArrowLeft className="h-4 w-4" /> Back to home
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Product metrics"
        subtitle={`Playr badminton MVP · last ${days} days`}
      />

      <Tabs value={String(days)} onValueChange={(value) => setDays(Number(value))}>
        <TabsList className="grid w-full grid-cols-3 rounded-full">
          {metricWindows.map((w) => (
            <TabsTrigger key={w.value} value={String(w.value)} className="rounded-full">
              {w.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {metrics.isPending ? <StatGridSkeleton count={9} /> : null}
      {metrics.isError ? <ErrorState onRetry={() => void metrics.refetch()} /> : null}

      {metrics.data ? (
        <>
          <section aria-label="Headline metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Total users" value={metrics.data.total_users} />
            <StatCard
              label="New users"
              value={metrics.data.new_users}
              hint={`in the last ${days} days`}
            />
            <StatCard
              label="Active users"
              value={metrics.data.active_users}
              hint="players with tracked activity"
            />
            <StatCard label="Matches created" value={metrics.data.matches_created} />
            <StatCard
              label="Matches joined"
              value={metrics.data.matches_joined}
              hint="joins excluding hosts"
            />
            <StatCard
              label="Completed matches"
              value={metrics.data.completed_matches}
              hint="results confirmed"
            />
            <StatCard
              label="Confirmation rate"
              value={percent(metrics.data.confirmation_rate)}
              hint={`${metrics.data.results_confirmed}/${metrics.data.results_submitted} results`}
            />
            <StatCard
              label="Dispute rate"
              value={percent(metrics.data.dispute_rate)}
              hint={`${metrics.data.results_disputed} disputed`}
            />
            <StatCard
              label="Matches / active player"
              value={metrics.data.avg_matches_per_active_player ?? "—"}
              hint="participations per active player"
            />
          </section>

          <section aria-label="Event volume">
            <SectionHeader title="Events" subtitle="Tracked product events in this window" />
            <Card className="divide-y divide-border p-0">
              {metrics.data.event_counts.length === 0 ? (
                <div className="p-5 text-sm text-muted-foreground">
                  No events recorded in this window yet.
                </div>
              ) : (
                metrics.data.event_counts.map((row) => (
                  <div
                    key={row.event}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3"
                  >
                    <span className="truncate text-sm font-bold">
                      {analyticsEventLabels[row.event as AnalyticsEvent] ?? row.event}
                    </span>
                    <span className="text-xs uppercase tracking-widest text-muted-foreground">
                      {row.users} {row.users === 1 ? "player" : "players"}
                    </span>
                    <span className="w-12 text-right font-display text-xl leading-none text-primary">
                      {row.count}
                    </span>
                  </div>
                ))
              )}
            </Card>
          </section>

          <section aria-label="Daily activity">
            <SectionHeader title="Daily activity" subtitle="Events and active players per day" />
            <Card className="p-4">
              {metrics.data.daily.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing tracked yet.</p>
              ) : (
                <ul className="space-y-2">
                  {metrics.data.daily.map((day) => {
                    const max = Math.max(...metrics.data!.daily.map((d) => d.events), 1);
                    return (
                      <li key={day.day} className="grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-3">
                        <span className="text-xs font-semibold text-muted-foreground">{day.day}</span>
                        <span className="h-2.5 rounded-full bg-surface">
                          <span
                            className="block h-2.5 rounded-full bg-lime-gradient"
                            style={{ width: `${Math.max((day.events / max) * 100, 4)}%` }}
                          />
                        </span>
                        <span className="text-right text-sm font-bold tabular-nums">
                          {day.events}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </section>

          <p className="flex items-center gap-2 pb-2 text-xs text-muted-foreground">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Events store behaviour only — no names, emails, contact details or free text.
          </p>
        </>
      ) : null}
    </div>
  );
}
