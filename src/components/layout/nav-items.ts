import { Home, Compass, CalendarCheck, Trophy, User } from "lucide-react";

export const navItems = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/my-games", label: "My Games", icon: CalendarCheck },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/profile", label: "Profile", icon: User },
] as const;
