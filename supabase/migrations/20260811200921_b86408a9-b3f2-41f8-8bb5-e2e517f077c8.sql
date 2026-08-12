-- Matches
CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sport_id uuid NOT NULL REFERENCES public.sports(id),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  format text NOT NULL DEFAULT 'doubles',
  match_date date NOT NULL,
  start_time time NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60,
  area text NOT NULL,
  venue_name text,
  city text NOT NULL DEFAULT 'Bhopal',
  skill_level text NOT NULL DEFAULT 'any',
  players_needed integer NOT NULL DEFAULT 4,
  note text,
  cost_per_player numeric(10,2),
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT matches_format_check CHECK (format IN ('singles','doubles')),
  CONSTRAINT matches_skill_check CHECK (skill_level IN ('beginner','intermediate','advanced','any')),
  CONSTRAINT matches_status_check CHECK (status IN ('open','full','cancelled','completed')),
  CONSTRAINT matches_duration_check CHECK (duration_minutes BETWEEN 30 AND 240),
  CONSTRAINT matches_players_check CHECK (players_needed BETWEEN 2 AND 4),
  CONSTRAINT matches_cost_check CHECK (cost_per_player IS NULL OR (cost_per_player >= 0 AND cost_per_player <= 100000)),
  CONSTRAINT matches_format_players_check CHECK (
    (format = 'singles' AND players_needed = 2) OR (format = 'doubles' AND players_needed = 4)
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.matches TO authenticated;
GRANT ALL ON public.matches TO service_role;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Matches are viewable by signed in users"
  ON public.matches FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can create their own matches"
  ON public.matches FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);
CREATE POLICY "Hosts can update their own matches"
  ON public.matches FOR UPDATE TO authenticated USING (auth.uid() = host_id) WITH CHECK (auth.uid() = host_id);
CREATE POLICY "Hosts can delete their own matches"
  ON public.matches FOR DELETE TO authenticated USING (auth.uid() = host_id);

CREATE TRIGGER update_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Matches must be scheduled in the future (validation trigger, not CHECK)
CREATE OR REPLACE FUNCTION public.validate_match_schedule()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.match_date + NEW.start_time) < (now() AT TIME ZONE 'Asia/Kolkata') - interval '5 minutes' THEN
    RAISE EXCEPTION 'Match cannot be scheduled in the past';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_match_schedule_trigger
  BEFORE INSERT ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_schedule();

-- Participants
CREATE TABLE public.match_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_host boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_participants TO authenticated;
GRANT ALL ON public.match_participants TO service_role;
ALTER TABLE public.match_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants are viewable by signed in users"
  ON public.match_participants FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can join matches as themselves"
  ON public.match_participants FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can leave matches they joined"
  ON public.match_participants FOR DELETE TO authenticated USING (auth.uid() = user_id AND is_host = false);

-- Capacity + timing guard for joins
CREATE OR REPLACE FUNCTION public.validate_match_join()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  m public.matches;
  taken integer;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id = NEW.match_id FOR UPDATE;
  IF m.id IS NULL THEN
    RAISE EXCEPTION 'Match not found';
  END IF;
  IF m.status IN ('cancelled','completed') THEN
    RAISE EXCEPTION 'This match is no longer open';
  END IF;
  IF NOT NEW.is_host AND (m.match_date + m.start_time) < (now() AT TIME ZONE 'Asia/Kolkata') THEN
    RAISE EXCEPTION 'This match has already started';
  END IF;

  SELECT count(*) INTO taken FROM public.match_participants WHERE match_id = NEW.match_id;
  IF taken >= m.players_needed THEN
    RAISE EXCEPTION 'This match is already full';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_match_join_trigger
  BEFORE INSERT ON public.match_participants
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_join();

-- Keep match status in sync with occupancy
CREATE OR REPLACE FUNCTION public.sync_match_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  target uuid := COALESCE(NEW.match_id, OLD.match_id);
  taken integer;
  needed integer;
  current_status text;
BEGIN
  SELECT players_needed, status INTO needed, current_status FROM public.matches WHERE id = target;
  IF needed IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT count(*) INTO taken FROM public.match_participants WHERE match_id = target;

  IF current_status IN ('open','full') THEN
    UPDATE public.matches
      SET status = CASE WHEN taken >= needed THEN 'full' ELSE 'open' END
      WHERE id = target;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER sync_match_status_trigger
  AFTER INSERT OR DELETE ON public.match_participants
  FOR EACH ROW EXECUTE FUNCTION public.sync_match_status();

-- The creator is automatically the first participant
CREATE OR REPLACE FUNCTION public.add_host_as_participant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.match_participants (match_id, user_id, is_host)
  VALUES (NEW.id, NEW.host_id, true)
  ON CONFLICT (match_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER add_host_as_participant_trigger
  AFTER INSERT ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.add_host_as_participant();

CREATE INDEX matches_date_idx ON public.matches (match_date, start_time);
CREATE INDEX match_participants_match_idx ON public.match_participants (match_id);
CREATE INDEX match_participants_user_idx ON public.match_participants (user_id);