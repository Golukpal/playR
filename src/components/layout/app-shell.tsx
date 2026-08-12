import { Link } from "@tanstack/react-router";
import { BarChart3, LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { navItems } from "./nav-items";
import { NotificationBell } from "./notification-bell";
import { PlayerAvatar } from "@/components/playr/player-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsAdmin } from "@/lib/analytics";
import { initialsFrom, useProfile, useSignOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

function Logo() {
  return (
    <Link to="/home" className="flex min-w-0 items-center gap-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime-gradient text-primary-foreground shadow-glow">
        <span className="font-display text-lg leading-none">P</span>
      </span>
      <span className="truncate font-display text-2xl leading-none tracking-wide">
        Playr
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const { data: isAdmin } = useIsAdmin();
  const signOut = useSignOut();
  const name = profile?.full_name || "Player";

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:font-bold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-6">
            <Logo />
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeProps={{ "aria-current": "page" }}
                  className="rounded-full px-3.5 py-2 text-sm font-bold uppercase tracking-wide text-muted-foreground transition-colors hover:bg-surface/60 hover:text-foreground data-[status=active]:bg-surface data-[status=active]:text-primary"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Your account and settings"
                className="tap-target grid place-items-center rounded-full"
              >
                <PlayerAvatar
                  player={{ name, initials: initialsFrom(name) }}
                  size="sm"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">
                  {name}
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {profile?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">Your profile</Link>
                </DropdownMenuItem>
                {isAdmin ? (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">
                      <BarChart3 className="h-4 w-4" /> Product metrics
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => void signOut()}>
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-5 md:pb-16 md:pt-8">
        {children}
      </main>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {navItems.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                activeProps={{ "aria-current": "page" }}
                className={cn(
                  "group relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground transition-colors",
                  "data-[status=active]:text-primary",
                )}
              >
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary opacity-0 transition-opacity group-data-[status=active]:opacity-100" />
                <item.icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
