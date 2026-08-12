import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pb-3">
      <div className="min-w-0">
        <h2 className="truncate text-2xl leading-none sm:text-3xl">{title}</h2>
        {subtitle ? (
          <p className={cn("mt-1 truncate text-sm text-muted-foreground", className)}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <Card className="gap-1 rounded-2xl p-4">
      <p className="text-eyebrow">
        {label}
      </p>
      <p className="font-display text-3xl leading-none">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}
