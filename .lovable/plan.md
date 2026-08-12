# Playr — MVP Plan

A modern social badminton app for Bhopal: find a game, find players, play, improve your rating.

## What the MVP includes

1. **Auth** — email/password + Google sign-in. Signed-out visitors see a landing page; the app lives behind login.
2. **Profile** — display name, username, avatar, city (default Bhopal), skill level (beginner/intermediate/advanced), preferred play times, bio. Public profile shows rating, stats, recent matches.
3. **Create a match** — sport (badminton only, but stored as a sport reference so more can be added later), format (singles / doubles), date + time, venue name and area (free text for now, no booking), player slots, skill preference, optional notes.
4. **Discover matches** — feed of upcoming open matches in the user's city, filterable by date, format, skill level, and area. Cards show host, slots left, time, place.
5. **Join / leave a match** — join fills a slot, waitlist when full, host can remove players, host can cancel the match. Everyone sees a participants list.
6. **Record results** — after the match time passes, any participant submits the score. Other side gets a pending confirmation; they confirm or dispute. Only confirmed results count toward rating and stats.
7. **Rating** — Elo-style rating per sport, starting at 1200, updated on confirmed results. Shown as a number plus a friendly tier label.
8. **Stats** — matches played, wins, losses, win rate, current streak, rating history sparkline.
9. **Leaderboard** — city leaderboard (Bhopal) by rating, with a minimum-matches threshold so it can't be gamed by one lucky win. Structured so state/national views can be added later.

## Out of scope (later steps)

Payments, venue booking, tournaments, chat, AI coaching, marketplace, ads, social feed, multi-sport UI.

## Screens

```text
/                       landing (signed out) -> redirects to /matches when signed in
/auth                   sign in / sign up
/matches                discover open matches
/matches/new            create match
/matches/$id            match detail: participants, join/leave, result entry
/results                pending results to confirm
/leaderboard            Bhopal rating leaderboard
/players/$username      public player profile
/profile                edit own profile
```

## Design direction

Energetic but clean modern sports-social feel: dark court-inspired surface, one bright accent (shuttle lime/green), bold condensed headings, rounded cards, generous spacing, mobile-first layouts. No dashboard-style density, no generic purple-on-white.

## Technical approach

- **Backend:** Lovable Cloud (database, auth, storage) — no external accounts needed.
- **Schema, multi-sport ready from day one:**
  - `sports` (seeded with badminton only)
  - `profiles` (1:1 with auth user; username unique, city)
  - `matches` (sport_id, host_id, format, starts_at, venue_name, area, city, capacity, skill_pref, status)
  - `match_participants` (match_id, user_id, team side, status: joined/waitlisted/removed)
  - `match_results` (match_id, submitted_by, score payload, winner side, status: pending/confirmed/disputed)
  - `player_ratings` (user_id, sport_id, rating, matches_played, wins, losses, streak)
  - `rating_history` (user_id, sport_id, match_id, rating_before, rating_after)
- **Security:** RLS on every table with explicit grants; profiles/matches readable by authenticated users, writes scoped to the owner/host; result confirmation restricted to match participants; ratings written only by trusted server-side logic, never by the client.
- **Rating math** runs server-side on result confirmation (Elo, K=32, doubles uses team average), inside a transaction-safe server function.
- **Frontend:** TanStack Start routes, protected app routes under the authenticated layout, TanStack Query for data, server functions for all writes, Zod validation on every form.

## Build order

1. Enable Cloud, schema + RLS + badminton seed.
2. Auth + profile onboarding.
3. Create match + discover feed.
4. Match detail, join/leave, participant management.
5. Result submission + confirmation.
6. Rating engine, stats, leaderboard.
7. Polish pass: empty states, loading skeletons, mobile check, page metadata.
