import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Flag, Trophy } from "lucide-react";
import { toast } from "sonner";

import { trackEvent } from "@/lib/analytics";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MatchRatingChanges } from "./rating-changes";

import type { MatchWithMeta } from "@/lib/matches";
import {
  gamesWon,
  scoreLine,
  useMatchResult,
  useRespondToResult,
  useSubmitResult,
  validateGame,
  winnerFromGames,
  type GameScore,
  type MatchResult,
} from "@/lib/results";

type GameInput = { a: string; b: string };

const EMPTY_GAMES: GameInput[] = [
  { a: "", b: "" },
  { a: "", b: "" },
  { a: "", b: "" },
];

/**
 * Result recording for a finished match: score entry for up to 3 games,
 * automatic winner detection, and confirm / dispute for the opposing side.
 */
export function ResultPanel({
  match,
  currentUserId,
}: {
  match: MatchWithMeta;
  currentUserId?: string | undefined;
}) {
  const { data: result, isPending } = useMatchResult(match.id);

  if (isPending) {
    return (
      <div className="h-28 animate-pulse rounded-2xl border border-border bg-surface/60" />
    );
  }

  if (!result) {
    return <ResultRecorder match={match} currentUserId={currentUserId} />;
  }

  return <ResultSummary match={match} result={result} currentUserId={currentUserId} />;
}

function ResultRecorder({
  match,
  currentUserId,
}: {
  match: MatchWithMeta;
  currentUserId?: string | undefined;
}) {
  const perSide = match.format === "singles" ? 1 : 2;
  const submit = useSubmitResult();
  const isParticipant = match.participants.some((p) => p.user_id === currentUserId);

  const [sides, setSides] = useState<Record<string, "a" | "b" | null>>(() => {
    const initial: Record<string, "a" | "b" | null> = {};
    match.participants.forEach((p, index) => {
      initial[p.user_id] = index < perSide ? "a" : index < perSide * 2 ? "b" : null;
    });
    return initial;
  });
  const [games, setGames] = useState<GameInput[]>(EMPTY_GAMES);
  const [open, setOpen] = useState(false);

  const teamA = match.participants.filter((p) => sides[p.user_id] === "a").map((p) => p.user_id);
  const teamB = match.participants.filter((p) => sides[p.user_id] === "b").map((p) => p.user_id);

  const filledGames = useMemo<GameScore[]>(
    () =>
      games
        .filter((g) => g.a.trim() !== "" && g.b.trim() !== "")
        .map((g) => ({ a: Number(g.a), b: Number(g.b) })),
    [games],
  );
  const gameErrors = games.map((g) => validateGame(g));
  const winner = winnerFromGames(filledGames);
  const won = gamesWon(filledGames);

  const problem =
    !isParticipant
      ? "Only players in this match can record the result"
      : match.status === "cancelled"
        ? "This match was cancelled"
        : teamA.length !== perSide || teamB.length !== perSide
          ? `Pick exactly ${perSide} player${perSide === 1 ? "" : "s"} per side`
          : gameErrors.some(Boolean)
            ? "Fix the game scores"
            : filledGames.length === 0
              ? "Enter at least one game score"
              : !winner
                ? "The games must produce a single winner"
                : null;

  const onSubmit = () => {
    submit.mutate(
      { matchId: match.id, teamA, teamB, games: filledGames },
      {
        onSuccess: () => {
          setOpen(false);
          trackEvent("result_submitted", {
            matchId: match.id,
            props: { format: match.format, games: filledGames.length, winner_team: winner },
          });
          toast.success("Result submitted", {
            description: "Your opponents were notified to confirm it.",
          });
        },
        onError: (error: Error) => {
          setOpen(false);
          toast.error(error.message);
        },
      },
    );
  };

  if (!isParticipant) {
    return (
      <Wrapper title="Result">
        <p className="text-sm text-muted-foreground">
          No result has been recorded for this match yet.
        </p>
      </Wrapper>
    );
  }

  return (
    <Wrapper title="Record result">
      <p className="text-sm text-muted-foreground">
        Enter the game scores. The winner is calculated from games won and your opponents
        confirm it before ratings change.
      </p>

      <div className="mt-4 space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          Sides · {perSide} per team
        </p>
        {match.participants.map((p) => (
          <div
            key={p.user_id}
            className="flex items-center gap-3 rounded-2xl bg-background/60 p-2.5"
          >
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {p.name}
              {p.user_id === currentUserId ? " (you)" : ""}
            </span>
            <div className="flex gap-1">
              {(["a", "b"] as const).map((side) => (
                <Button
                  key={side}
                  type="button"
                  size="sm"
                  variant={sides[p.user_id] === side ? "default" : "outline"}
                  className="h-9 px-3 text-xs"
                  onClick={() =>
                    setSides((prev) => ({
                      ...prev,
                      [p.user_id]: prev[p.user_id] === side ? null : side,
                    }))
                  }
                >
                  Team {side.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          Games · up to 3
        </p>
        {games.map((game, index) => (
          <div key={index} className="space-y-1">
            <div className="flex items-center gap-3">
              <Label className="w-16 shrink-0 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Game {index + 1}
              </Label>
              <Input
                inputMode="numeric"
                aria-label={`Game ${index + 1} team A score`}
                placeholder="21"
                value={game.a}
                onChange={(e) =>
                  setGames((prev) =>
                    prev.map((g, i) => (i === index ? { ...g, a: e.target.value } : g)),
                  )
                }
                className="h-11 rounded-2xl text-center"
              />
              <span className="text-muted-foreground">-</span>
              <Input
                inputMode="numeric"
                aria-label={`Game ${index + 1} team B score`}
                placeholder="18"
                value={game.b}
                onChange={(e) =>
                  setGames((prev) =>
                    prev.map((g, i) => (i === index ? { ...g, b: e.target.value } : g)),
                  )
                }
                className="h-11 rounded-2xl text-center"
              />
            </div>
            {gameErrors[index] ? (
              <p className="pl-16 text-xs text-destructive">{gameErrors[index]}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-background/60 p-3">
        <Trophy className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold">
          {winner ? `Team ${winner.toUpperCase()} wins ${Math.max(won.a, won.b)}-${Math.min(won.a, won.b)}` : "Winner: pending"}
        </span>
        {filledGames.length > 0 ? (
          <span className="text-xs text-muted-foreground">{scoreLine(filledGames)}</span>
        ) : null}
      </div>

      <Button
        className="mt-4 w-full rounded-full font-bold"
        disabled={Boolean(problem) || submit.isPending}
        onClick={() => setOpen(true)}
      >
        <ClipboardList className="h-4 w-4" /> Submit result
      </Button>
      {problem ? (
        <p className="mt-2 text-center text-xs text-muted-foreground">{problem}</p>
      ) : null}

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit this result?</AlertDialogTitle>
            <AlertDialogDescription>
              {scoreLine(filledGames)} — Team {winner?.toUpperCase()} wins. Your opponents must
              confirm it before it counts. You can't edit it after submitting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full font-bold">Back</AlertDialogCancel>
            <AlertDialogAction className="rounded-full font-bold" onClick={onSubmit}>
              Submit result
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Wrapper>
  );
}

function ResultSummary({
  match,
  result,
  currentUserId,
}: {
  match: MatchWithMeta;
  result: MatchResult;
  currentUserId?: string | undefined;
}) {
  const respond = useRespondToResult();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");

  const nameOf = (id: string) =>
    match.participants.find((p) => p.user_id === id)?.name ?? "Player";
  const won = gamesWon(result.games);
  const submitterSide = result.team_a.includes(result.submitted_by) ? "a" : "b";
  const opponents = submitterSide === "a" ? result.team_b : result.team_a;
  const canRespond =
    result.status === "pending" && Boolean(currentUserId) && opponents.includes(currentUserId!);

  const title =
    result.status === "pending"
      ? "Awaiting result confirmation"
      : result.status === "confirmed"
        ? "Result confirmed"
        : "Result disputed";

  return (
    <Wrapper title={title}>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["a", "b"] as const).map((side) => {
          const players = side === "a" ? result.team_a : result.team_b;
          const isWinner = result.winner_team === side;
          return (
            <div
              key={side}
              className={`rounded-2xl border p-3 ${isWinner ? "border-primary/50 bg-primary/10" : "border-border bg-background/60"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Team {side.toUpperCase()}
                </p>
                {isWinner ? (
                  <Badge className="rounded-full text-[10px] font-bold uppercase tracking-wider">
                    Winner
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-sm font-semibold">
                {players.map(nameOf).join(" & ")}
              </p>
              <p className="mt-1 font-display text-2xl leading-none text-primary">
                {side === "a" ? won.a : won.b}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {result.games.map((game, index) => (
          <span
            key={index}
            className="rounded-full bg-background/60 px-3 py-1 text-xs font-semibold"
          >
            G{index + 1} · {game.a}-{game.b}
          </span>
        ))}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Submitted by {nameOf(result.submitted_by)}.{" "}
        {result.status === "pending"
          ? "Ratings stay unchanged until the opposing side confirms."
          : result.status === "confirmed"
            ? `Confirmed by ${nameOf(result.confirmed_by ?? "")}. Ratings were updated once and are final.`
            : `Disputed by ${nameOf(result.disputed_by ?? "")} and flagged for manual review. Ratings are not updated.`}
      </p>

      {result.status === "confirmed" ? (
        <div className="mt-4">
          <MatchRatingChanges
            matchId={match.id}
            currentUserId={currentUserId}
            nameOf={nameOf}
          />
        </div>
      ) : null}


      {result.status === "disputed" && result.dispute_reason ? (
        <p className="mt-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          “{result.dispute_reason}”
        </p>
      ) : null}

      {canRespond ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button
            className="rounded-full font-bold"
            disabled={respond.isPending}
            onClick={() =>
              respond.mutate(
                { resultId: result.id, matchId: match.id, action: "confirm" },
                {
                  onSuccess: () => {
                    trackEvent("result_confirmed", { matchId: match.id });
                    trackEvent("match_completed", {
                      matchId: match.id,
                      props: { format: match.format },
                    });
                    toast.success("Result confirmed");
                  },
                  onError: (error: Error) => toast.error(error.message),
                },
              )
            }
          >
            <CheckCircle2 className="h-4 w-4" /> Confirm result
          </Button>
          <Button
            variant="outline"
            className="rounded-full font-bold text-destructive hover:text-destructive"
            disabled={respond.isPending}
            onClick={() => setDisputeOpen(true)}
          >
            <Flag className="h-4 w-4" /> Dispute result
          </Button>
        </div>
      ) : result.status === "pending" ? (
        <p className="mt-4 rounded-2xl bg-background/60 p-3 text-xs text-muted-foreground">
          Waiting for {opponents.map(nameOf).join(" & ")} to confirm.
        </p>
      ) : null}

      <AlertDialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Dispute this result?</AlertDialogTitle>
            <AlertDialogDescription>
              The match will be marked as disputed and kept for manual review. No ratings are
              updated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            placeholder="What's wrong with the score? (optional)"
            className="rounded-2xl"
          />
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full font-bold">Back</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full font-bold"
              onClick={() =>
                respond.mutate(
                  { resultId: result.id, matchId: match.id, action: "dispute", reason },
                  {
                    onSuccess: () => {
                      trackEvent("result_disputed", {
                        matchId: match.id,
                        props: { had_reason: reason.trim() !== "" },
                      });
                      toast.success("Result disputed — flagged for review");
                    },
                    onError: (error: Error) => toast.error(error.message),
                  },
                )
              }
            >
              Dispute result
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Wrapper>
  );
}

function Wrapper({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-surface/60 p-4">
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        {title}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}
