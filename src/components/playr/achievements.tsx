import { Lock, Trophy } from "lucide-react";

import { Card } from "@/components/ui/card";
import type { Achievement } from "@/lib/player";
import { cn } from "@/lib/utils";

export function AchievementGrid({ achievements }: { achievements: Achievement[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {achievements.map((a) => (
        <Card
          key={a.id}
          className={cn(
            "gap-2 rounded-2xl border-border p-4 shadow-card",
            a.earned ? "bg-court" : "bg-card opacity-60",
          )}
        >
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full",
              a.earned ? "bg-primary/15 text-primary" : "bg-muted/40 text-muted-foreground",
            )}
          >
            {a.earned ? <Trophy className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          </div>
          <p className="text-sm font-bold uppercase tracking-wide">{a.label}</p>
          <p className="text-xs text-muted-foreground">{a.description}</p>
        </Card>
      ))}
    </div>
  );
}
