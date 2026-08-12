import { Badge } from "@/components/ui/badge";
import { matchStateLabels, type MatchState } from "@/lib/matches";

const stateStyles: Record<MatchState, string> = {
  open: "bg-primary/15 text-primary",
  full: "bg-warning/15 text-warning",
  cancelled: "bg-destructive/15 text-destructive",
  completed: "bg-info/15 text-info",
  awaiting_result: "bg-warning/15 text-warning",
  awaiting_confirmation: "bg-warning/15 text-warning",
  result_confirmed: "bg-info/15 text-info",
  result_disputed: "bg-destructive/15 text-destructive",
};

export function MatchStatusBadge({ state }: { state: MatchState }) {
  return (
    <Badge
      variant="outline"
      className={`shrink-0 rounded-full border-transparent px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${stateStyles[state]}`}
    >
      {matchStateLabels[state]}
    </Badge>
  );
}
