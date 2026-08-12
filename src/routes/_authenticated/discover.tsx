import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import { LiveMatchCard } from "@/components/playr/live-match-card";
import { SectionHeader } from "@/components/playr/section";
import { EmptyState, ErrorState, MatchListSkeleton } from "@/components/playr/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/lib/auth";
import { addDaysISO, istToday, matchSkillOptions, useMatchFeed } from "@/lib/matches";

export const Route = createFileRoute("/_authenticated/discover")({
  head: () => ({
    meta: [
      { title: "Discover badminton matches in Bhopal — Playr" },
      {
        name: "description",
        content:
          "Browse open badminton matches near you in Bhopal and join a game that fits your level, area, time and budget.",
      },
      { property: "og:title", content: "Discover badminton matches in Bhopal" },
      {
        property: "og:description",
        content: "Filter open games by date, time, format, area, skill level and price.",
      },
    ],
  }),
  component: DiscoverPage,
});

type Range = "today" | "week" | "all";
type TimeSlot = "any" | "morning" | "afternoon" | "evening";
type Sort = "soonest" | "relevant" | "cheapest";

const timeSlots: { value: TimeSlot; label: string }[] = [
  { value: "any", label: "Any time" },
  { value: "morning", label: "Morning (before 12)" },
  { value: "afternoon", label: "Afternoon (12–5)" },
  { value: "evening", label: "Evening (after 5)" },
];

const priceOptions = [
  { value: "any", label: "Any price" },
  { value: "free", label: "Free only" },
  { value: "100", label: "Under ₹100" },
  { value: "200", label: "Under ₹200" },
  { value: "400", label: "Under ₹400" },
];

function inSlot(time: string, slot: TimeSlot) {
  if (slot === "any") return true;
  const hour = Number(time.slice(0, 2));
  if (slot === "morning") return hour < 12;
  if (slot === "afternoon") return hour >= 12 && hour < 17;
  return hour >= 17;
}

function DiscoverPage() {
  const { data: user } = useCurrentUser();
  const { data: matches, isPending, isError, refetch } = useMatchFeed();
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>("all");
  const [slot, setSlot] = useState<TimeSlot>("any");
  const [skill, setSkill] = useState<string>("any-level");
  const [format, setFormat] = useState<string>("any");
  const [area, setArea] = useState<string>("any");
  const [price, setPrice] = useState<string>("any");
  const [sort, setSort] = useState<Sort>("soonest");
  const [showFilters, setShowFilters] = useState(false);

  const today = istToday();
  const weekEnd = addDaysISO(today, 7);
  const term = search.trim().toLowerCase();

  const areas = useMemo(
    () => Array.from(new Set((matches ?? []).map((m) => m.area))).sort(),
    [matches],
  );

  const visible = useMemo(() => {
    const list = (matches ?? []).filter((match) => {
      if (range === "today" && match.match_date !== today) return false;
      if (range === "week" && match.match_date > weekEnd) return false;
      if (!inSlot(match.start_time, slot)) return false;
      if (skill !== "any-level" && match.skill_level !== skill) return false;
      if (format !== "any" && match.format !== format) return false;
      if (area !== "any" && match.area !== area) return false;
      if (price !== "any") {
        const cost = match.cost_per_player;
        if (price === "free") {
          if (cost !== null && Number(cost) !== 0) return false;
        } else if (cost !== null && Number(cost) >= Number(price)) return false;
      }
      if (!term) return true;
      return (
        match.area.toLowerCase().includes(term) ||
        (match.venue_name ?? "").toLowerCase().includes(term) ||
        match.city.toLowerCase().includes(term)
      );
    });

    const soonest = (a: (typeof list)[number], b: (typeof list)[number]) =>
      `${a.match_date}${a.start_time}`.localeCompare(`${b.match_date}${b.start_time}`);

    if (sort === "cheapest") {
      return [...list].sort(
        (a, b) => Number(a.cost_per_player ?? 0) - Number(b.cost_per_player ?? 0) || soonest(a, b),
      );
    }
    if (sort === "relevant") {
      // Fewest spots left first (closest to kicking off), then soonest.
      return [...list].sort((a, b) => a.spotsLeft - b.spotsLeft || soonest(a, b));
    }
    return [...list].sort(soonest);
  }, [matches, range, today, weekEnd, slot, skill, format, area, price, term, sort]);

  const resetFilters = () => {
    setSearch("");
    setRange("all");
    setSlot("any");
    setSkill("any-level");
    setFormat("any");
    setArea("any");
    setPrice("any");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeader title="Discover" subtitle="Open badminton matches in Bhopal" />
        <Button asChild>
          <Link to="/create-match">
            <Plus className="h-4 w-4" /> Create Game
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search venue or area"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-full border-border bg-card pl-10"
            aria-label="Search venue or area"
          />
        </div>
        <Button
          variant={showFilters ? "default" : "outline"}
          aria-expanded={showFilters}
          aria-controls="discover-filters"
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal className="h-4 w-4" /> Filters
        </Button>
      </div>

      <Tabs value={range} onValueChange={(value) => setRange(value as Range)}>
        <TabsList className="w-full rounded-full bg-card p-1">
          <TabsTrigger value="today" className="flex-1">
            Today
          </TabsTrigger>
          <TabsTrigger value="week" className="flex-1">
            This week
          </TabsTrigger>
          <TabsTrigger value="all" className="flex-1">
            All
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {showFilters ? (
        <div id="discover-filters" className="grid gap-3 rounded-3xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
          <FilterSelect value={slot} onChange={(v) => setSlot(v as TimeSlot)} label="Time">
            {timeSlots.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </FilterSelect>

          <FilterSelect value={skill} onChange={setSkill} label="Skill level">
            <SelectItem value="any-level">All levels</SelectItem>
            {matchSkillOptions.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </FilterSelect>

          <FilterSelect value={format} onChange={setFormat} label="Format">
            <SelectItem value="any">Singles & doubles</SelectItem>
            <SelectItem value="singles">Singles</SelectItem>
            <SelectItem value="doubles">Doubles</SelectItem>
          </FilterSelect>

          <FilterSelect value={area} onChange={setArea} label="Area">
            <SelectItem value="any">All areas</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
          </FilterSelect>

          <FilterSelect value={price} onChange={setPrice} label="Price">
            {priceOptions.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </FilterSelect>

          <FilterSelect value={sort} onChange={(v) => setSort(v as Sort)} label="Sort by">
            <SelectItem value="soonest">Soonest</SelectItem>
            <SelectItem value="relevant">Most relevant</SelectItem>
            <SelectItem value="cheapest">Lowest cost</SelectItem>
          </FilterSelect>
        </div>
      ) : null}

      {isPending ? (
        <MatchListSkeleton />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No games found nearby"
          description="Try widening your filters — or be the first to host a game in your area."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={resetFilters}>
                Clear filters
              </Button>
              <Button asChild>
                <Link to="/create-match">Create Game</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
          {visible.map((match) => (
            <LiveMatchCard key={match.id} match={match} currentUserId={user?.id} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1">
      <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-11 w-full rounded-full border-border bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </label>
  );
}
