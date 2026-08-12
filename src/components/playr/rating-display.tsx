import { TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { SkillTier } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export function RatingDisplay({
  rating,
  tier,
  trend,
  size = "md",
  className,
}: {
  rating: number;
  tier?: SkillTier;
  trend?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            "font-display leading-none text-primary",
            size === "sm" && "text-xl",
            size === "md" && "text-3xl",
            size === "lg" && "text-5xl",
          )}
        >
          {rating}
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          pts
        </span>
      </div>
      {tier ? <SkillBadge tier={tier} /> : null}
      {typeof trend === "number" && trend !== 0 ? (
        <span
          className={cn(
            "flex items-center gap-0.5 text-xs font-semibold",
            trend > 0 ? "text-success" : "text-destructive",
          )}
        >
          <TrendingUp className={cn("h-3.5 w-3.5", trend < 0 && "rotate-180")} />
          {trend > 0 ? `+${trend}` : trend}
        </span>
      ) : null}
    </div>
  );
}

export function SkillBadge({ tier }: { tier: SkillTier }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full border-transparent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
        tier === "Beginner" && "bg-accent/15 text-accent",
        tier === "Intermediate" && "bg-warning/15 text-warning",
        tier === "Advanced" && "bg-primary/15 text-primary",
      )}
    >
      {tier}
    </Badge>
  );
}
