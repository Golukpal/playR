import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMarkNotificationsRead, useNotifications } from "@/lib/notifications";

/** Bell with unread count; opening it marks everything as read. */
export function NotificationBell() {
  const { data: notifications } = useNotifications();
  const markRead = useMarkNotificationsRead();
  const items = notifications ?? [];
  const unread = items.filter((n) => !n.read_at);

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open && unread.length > 0) markRead.mutate(unread.map((n) => n.id));
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Notifications${unread.length > 0 ? ` (${unread.length} unread)` : ""}`}
          className="relative rounded-full text-muted-foreground"
        >
          <Bell className="h-5 w-5" />
          {unread.length > 0 ? (
            <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 font-display text-[10px] leading-none text-primary-foreground">
              {unread.length}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            Nothing yet. Match result updates show up here.
          </p>
        ) : (
          <ul className="max-h-80 overflow-y-auto">
            {items.map((n) => {
              const body = (
                <div className={`rounded-xl px-2 py-2 ${n.read_at ? "" : "bg-surface/60"}`}>
                  <p className="text-sm font-semibold">{n.title}</p>
                  {n.body ? (
                    <p className="text-xs text-muted-foreground">{n.body}</p>
                  ) : null}
                </div>
              );
              return (
                <li key={n.id}>
                  {n.match_id ? (
                    <Link to="/matches/$matchId" params={{ matchId: n.match_id }}>
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
