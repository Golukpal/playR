ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio text;

ALTER TABLE public.player_sport_profiles
  ADD COLUMN IF NOT EXISTS preferred_areas text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS current_streak integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS highest_rating integer NOT NULL DEFAULT 1000;

UPDATE public.player_sport_profiles
SET preferred_areas = ARRAY[preferred_area]
WHERE preferred_area IS NOT NULL
  AND preferred_area <> ''
  AND cardinality(preferred_areas) = 0;

UPDATE public.player_sport_profiles
SET highest_rating = GREATEST(highest_rating, rating);