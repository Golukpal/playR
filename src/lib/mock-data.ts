export type SkillTier = "Beginner" | "Intermediate" | "Advanced";

export type Player = {
  id: string;
  name: string;
  username: string;
  initials: string;
  rating: number;
  tier: SkillTier;
  area: string;
};

export type Match = {
  id: string;
  title: string;
  format: "Singles" | "Doubles";
  venue: string;
  area: string;
  day: string;
  time: string;
  slotsTotal: number;
  slotsFilled: number;
  skill: SkillTier;
  host: Player;
  status: "open" | "full" | "joined" | "completed";
};

export const currentUser: Player = {
  id: "u-1",
  name: "Golu Pal",
  username: "golu",
  initials: "GP",
  rating: 1284,
  tier: "Intermediate",
  area: "Arera Colony, Bhopal",
};

export const players: Player[] = [
  { id: "u-2", name: "Aditi Sharma", username: "aditi", initials: "AS", rating: 1462, tier: "Advanced", area: "New Market" },
  { id: "u-3", name: "Rohit Verma", username: "rohitv", initials: "RV", rating: 1401, tier: "Advanced", area: "Kolar Road" },
  { id: "u-4", name: "Neha Jain", username: "nehaj", initials: "NJ", rating: 1355, tier: "Intermediate", area: "Shahpura" },
  { id: "u-5", name: "Imran Khan", username: "imk", initials: "IK", rating: 1310, tier: "Intermediate", area: "MP Nagar" },
  currentUser,
  { id: "u-6", name: "Pooja Yadav", username: "poojay", initials: "PY", rating: 1243, tier: "Intermediate", area: "Bairagarh" },
  { id: "u-7", name: "Sameer Rao", username: "sameer", initials: "SR", rating: 1188, tier: "Beginner", area: "Ayodhya Bypass" },
];

export const matches: Match[] = [
  {
    id: "m-1",
    title: "Evening doubles rally",
    format: "Doubles",
    venue: "Prakash Taran Pushkar Court",
    area: "Arera Colony",
    day: "Today",
    time: "7:00 PM",
    slotsTotal: 4,
    slotsFilled: 3,
    skill: "Intermediate",
    host: players[0]!,
    status: "open",
  },
  {
    id: "m-2",
    title: "Morning singles practice",
    format: "Singles",
    venue: "TT Nagar Stadium",
    area: "TT Nagar",
    day: "Tomorrow",
    time: "6:30 AM",
    slotsTotal: 2,
    slotsFilled: 1,
    skill: "Advanced",
    host: players[1]!,
    status: "open",
  },
  {
    id: "m-3",
    title: "Beginner-friendly knock",
    format: "Doubles",
    venue: "Kolar Sports Arena",
    area: "Kolar Road",
    day: "Wed",
    time: "8:00 PM",
    slotsTotal: 4,
    slotsFilled: 4,
    skill: "Beginner",
    host: players[5]!,
    status: "full",
  },
  {
    id: "m-4",
    title: "Weekend smash session",
    format: "Doubles",
    venue: "Shahpura Shuttle Club",
    area: "Shahpura",
    day: "Sat",
    time: "5:30 PM",
    slotsTotal: 4,
    slotsFilled: 2,
    skill: "Intermediate",
    host: players[2]!,
    status: "open",
  },
];

export const myMatches: Match[] = [
  { ...matches[0]!, status: "joined" },
  {
    ...matches[3]!,
    id: "m-5",
    day: "Last Sat",
    status: "completed",
    slotsFilled: 4,
  },
];

export const leaderboard = [...players].sort((a, b) => b.rating - a.rating);

export const myStats = {
  played: 24,
  wins: 15,
  losses: 9,
  streak: 3,
  winRate: 63,
};
