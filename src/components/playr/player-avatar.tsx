import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { Player } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
};

export function PlayerAvatar({
  player,
  size = "md",
  avatarUrl,
  className,
}: {
  player: Pick<Player, "name" | "initials">;
  size?: keyof typeof sizes;
  avatarUrl?: string | null | undefined;
  className?: string;
}) {
  return (
    <Avatar
      className={cn(
        "border border-border bg-surface ring-2 ring-primary/20",
        sizes[size],
        className,
      )}
    >
      {avatarUrl ? <AvatarImage src={avatarUrl} alt={`${player.name}'s profile photo`} /> : null}
      <AvatarFallback className="bg-surface font-semibold text-foreground">
        {player.initials}
      </AvatarFallback>
    </Avatar>
  );
}
