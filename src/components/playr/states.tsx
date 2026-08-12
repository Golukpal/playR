import { AlertTriangle, CheckCircle2, Inbox, Loader2, RefreshCw } from "lucide-react";
import type { ComponentType, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Inline spinner for pending actions. Always paired with visible text. */
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} aria-hidden="true" />;
}

/** Full-section loading indicator, announced to screen readers. */
export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-muted-foreground"
    >
      <Spinner className="text-primary" />
      {label}…
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  description: string;
  icon?: ComponentType<{ className?: string }>;
  action?: ReactNode;
}) {
  return (
    <Card className="items-center gap-3 border-dashed bg-card/50 px-6 py-12 text-center shadow-none">
      <span
        className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface text-primary"
        aria-hidden="true"
      >
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="text-xl leading-none">{title}</h3>
      <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      {action}
    </Card>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this right now. Give it another shot.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <Card
      role="alert"
      className="items-center gap-3 border-destructive/30 bg-destructive/5 px-6 py-12 text-center shadow-none"
    >
      <span
        className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-destructive/15 text-destructive"
        aria-hidden="true"
      >
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h3 className="text-xl leading-none">{title}</h3>
      <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      ) : null}
    </Card>
  );
}

/** Inline success confirmation, e.g. after a result is confirmed. */
export function SuccessNote({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/10 p-4"
    >
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold leading-tight">{title}</p>
        {description ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading profile">
      <Card className="gap-4 p-5">
        <div className="flex items-center gap-4">
          <Skeleton className="h-24 w-24 shrink-0 rounded-full bg-surface" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-7 w-40 bg-surface" />
            <Skeleton className="h-4 w-24 bg-surface" />
            <Skeleton className="h-8 w-28 bg-surface" />
          </div>
        </div>
        <Skeleton className="h-11 w-full rounded-full bg-surface" />
      </Card>
      <StatGridSkeleton />
    </div>
  );
}

export function StatGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-2xl bg-surface" />
      ))}
    </div>
  );
}

export function MatchListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      className="grid gap-3 sm:grid-cols-2"
      role="status"
      aria-label="Loading matches"
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="gap-3 p-4">
          <Skeleton className="h-4 w-32 bg-surface" />
          <Skeleton className="h-6 w-3/4 bg-surface" />
          <Skeleton className="h-4 w-1/2 bg-surface" />
          <Skeleton className="h-11 w-full rounded-full bg-surface" />
        </Card>
      ))}
    </div>
  );
}

export function RowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Loading players">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-card p-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-full bg-surface" />
          <Skeleton className="h-4 w-40 bg-surface" />
          <Skeleton className="ml-auto h-4 w-12 bg-surface" />
        </div>
      ))}
    </div>
  );
}
