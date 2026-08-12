import { useState } from "react";
import { Ban, LogOut } from "lucide-react";
import { toast } from "sonner";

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
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";
import { usePlayerSportProfile } from "@/lib/auth";
import {
  isPastSlot,
  meetsSkillRequirement,
  useCancelMatch,
  useJoinMatch,
  useLeaveMatch,
  type MatchWithMeta,
} from "@/lib/matches";

/**
 * Join / leave / cancel controls for a match. Validation mirrors the database
 * triggers so the UI explains what is wrong before the request is made.
 */
export function MatchActions({
  match,
  currentUserId,
  size = "default",
}: {
  match: MatchWithMeta;
  currentUserId?: string | undefined;
  size?: "default" | "compact";
}) {
  const join = useJoinMatch();
  const leave = useLeaveMatch();
  const cancel = useCancelMatch();
  const { data: myPlayer } = usePlayerSportProfile();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const me = match.participants.find((p) => p.user_id === currentUserId);
  const isHost = Boolean(me?.is_host);
  const isJoined = Boolean(me);
  const isCancelled = match.status === "cancelled";
  const isFull = match.spotsLeft === 0;
  const started = isPastSlot(match.match_date, match.start_time);
  const eligible = meetsSkillRequirement(match.skill_level, myPlayer?.skill_level);
  const busy = join.isPending || leave.isPending || cancel.isPending;

  const label = isCancelled
    ? "Match cancelled"
    : started
      ? "Match started"
      : isHost
        ? "You're hosting"
        : isJoined
          ? "Leave game"
          : isFull
            ? "Match full"
            : !eligible
              ? `${match.skill_level} players only`
              : size === "compact"
                ? `Join Game · ${match.spotsLeft} spot${match.spotsLeft === 1 ? "" : "s"} left`
                : "Join Game";

  const disabled =
    busy || isCancelled || started || isHost || (!isJoined && (isFull || !eligible));

  const onPrimary = () => {
    if (isJoined) {
      setConfirmLeave(true);
      return;
    }
    join.mutate(match.id, {
      onSuccess: () => {
        trackEvent("match_joined", {
          matchId: match.id,
          props: { format: match.format, skill_level: match.skill_level },
        });
        toast.success("You're in! See you on court.", {
          description: `${match.filled + 1}/${match.players_needed} players confirmed`,
        });
      },
      onError: (error: Error) => toast.error(error.message),
    });
  };

  return (
    <>
      <div className="grid gap-2">
        <Button
          className="w-full rounded-full font-bold"
          variant={isJoined || disabled ? "secondary" : "default"}
          disabled={disabled}
          onClick={onPrimary}
        >
          {isJoined && !isHost && !started && !isCancelled ? (
            <LogOut className="h-4 w-4" />
          ) : null}
          {label}
        </Button>

        {isHost && !isCancelled && !started ? (
          <Button
            variant="outline"
            className="w-full rounded-full font-bold text-destructive hover:text-destructive"
            disabled={busy}
            onClick={() => setConfirmCancel(true)}
          >
            <Ban className="h-4 w-4" /> Cancel Match
          </Button>
        ) : null}

        {!isJoined && !eligible && !isFull && !started && !isCancelled ? (
          <p className="text-center text-xs text-muted-foreground">
            This game needs {match.skill_level} level. Update your level in Edit Profile to join.
          </p>
        ) : null}
      </div>

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this match?</AlertDialogTitle>
            <AlertDialogDescription>
              Your spot opens up for another player right away. You can join again later if
              it's still open.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full font-bold">Stay in</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full font-bold"
              onClick={() =>
                leave.mutate(match.id, {
                  onSuccess: () => {
                    trackEvent("match_left", { matchId: match.id });
                    toast.success("You left the match");
                  },
                  onError: (error: Error) => toast.error(error.message),
                })
              }
            >
              Leave game
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this match?</AlertDialogTitle>
            <AlertDialogDescription>
              As the host you can't leave your own game — cancelling removes it from Discover
              for all {match.filled} player{match.filled === 1 ? "" : "s"}. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full font-bold">Keep match</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full font-bold"
              onClick={() =>
                cancel.mutate(match.id, {
                  onSuccess: () => {
                    trackEvent("match_cancelled", {
                      matchId: match.id,
                      props: { players_joined: match.filled },
                    });
                    toast.success("Match cancelled");
                  },
                  onError: (error: Error) => toast.error(error.message),
                })
              }
            >
              Cancel match
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
