import { TrendingDown, TrendingUp } from "lucide-react";

import { formatRatingChange, useMatchRatingChanges, type RatingChange } from "@/lib/rating";

/**
 * Rating changes for a confirmed match: "You won! 1000 → 1016 (+16)" for the
 * signed-in player plus every other player's change.
 */
export function MatchRatingChanges({
  matchId,
  currentUserId,
  nameOf,
}: {
  matchId: string;
  currentUserId?: string | undefined;
  nameOf: (userId: string) => string;
}) {
  const { data: changes = [], isPending } = useMatchRatingChanges(matchId);

  if (isPending) {
    return <div className="h-20 animate-pulse rounded-2xl bg-background/60" />;
  }
  if (changes.length === 0) return null;

  const mine = changes.find((c) => c.user_id === currentUserId);
  const others = changes.filter((c) => c.user_id !== currentUserId);

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        Rating update
      </p>

      {mine ? (
        <div
          className={`rounded-2xl border p-3 ${
            mine.outcome === "win"
              ? "border-primary/50 bg-primary/10"
              : "border-border bg-background/60"
          }`}
        >
          <p className="font-display text-xl leading-none">
            {mine.outcome === "win" ? "You won!" : "You lost"}
          </p>
          <RatingLine change={mine} label="Rating" emphasis />
        </div>
      ) : null}

      {others.map((change) => (
        <div key={change.id} className="rounded-2xl bg-background/60 p-3">
          <RatingLine change={change} label={nameOf(change.user_id)} />
        </div>
      ))}
    </div>
  );
}

function RatingLine({
  change,
  label,
  emphasis = false,
}: {
  change: RatingChange;
  label: string;
  emphasis?: boolean;
}) {
  const up = change.rating_change > 0;
  return (
    <div className={`flex items-center justify-between gap-3 ${emphasis ? "mt-2" : ""}`}>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          {label}
        </p>
        <p className="text-sm font-semibold">
          {change.previous_rating} → <span className="text-primary">{change.new_rating}</span>
        </p>
      </div>
      <span
        className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${
          up ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive"
        }`}
      >
        {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
        {formatRatingChange(change.rating_change)}
      </span>
    </div>
  );
}

/** Compact "+16" pill used on completed match cards. */
export function RatingChangePill({ change }: { change: number }) {
  const up = change > 0;
  return (
    <span className={up ? "text-primary" : change < 0 ? "text-destructive" : undefined}>
      {formatRatingChange(change)}
    </span>
  );
}
