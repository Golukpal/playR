-- 1. PRIVACY: stop exposing email / date_of_birth of other users through the Data API.
REVOKE SELECT ON public.profiles FROM authenticated;
REVOKE SELECT ON public.profiles FROM anon;
REVOKE UPDATE ON public.profiles FROM authenticated;
REVOKE INSERT ON public.profiles FROM authenticated;

GRANT SELECT (id, full_name, city, avatar_url, bio, onboarding_completed, created_at, updated_at)
  ON public.profiles TO authenticated;
GRANT UPDATE (full_name, city, avatar_url, bio, date_of_birth, onboarding_completed, updated_at)
  ON public.profiles TO authenticated;
GRANT INSERT (id, full_name, city, avatar_url, bio, date_of_birth, onboarding_completed)
  ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- 2. RESULTS: make the access rule itself enforce "only the opposing side, only while pending".
DROP POLICY IF EXISTS "Participants can respond to a result" ON public.match_results;

CREATE POLICY "Opponents can respond to a pending result"
ON public.match_results
FOR UPDATE
TO authenticated
USING (
  status = 'pending'
  AND auth.uid() IS NOT NULL
  AND auth.uid() = ANY (
    CASE WHEN submitted_by = ANY(team_a) THEN team_b ELSE team_a END
  )
)
WITH CHECK (
  status IN ('confirmed', 'disputed')
);

-- 3. Shared validation helpers.
CREATE OR REPLACE FUNCTION public.validate_match_payload()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  expected_players integer;
BEGIN
  IF NEW.format NOT IN ('singles','doubles') THEN
    RAISE EXCEPTION 'Invalid match format';
  END IF;
  IF NEW.skill_level NOT IN ('beginner','intermediate','advanced','any') THEN
    RAISE EXCEPTION 'Invalid skill level';
  END IF;

  expected_players := CASE WHEN NEW.format = 'singles' THEN 2 ELSE 4 END;
  IF NEW.players_needed <> expected_players THEN
    RAISE EXCEPTION 'A % match needs exactly % players', NEW.format, expected_players;
  END IF;

  IF NEW.duration_minutes < 30 OR NEW.duration_minutes > 300 THEN
    RAISE EXCEPTION 'Duration must be between 30 and 300 minutes';
  END IF;

  IF NEW.cost_per_player IS NOT NULL THEN
    IF NEW.cost_per_player < 0 OR NEW.cost_per_player > 5000 THEN
      RAISE EXCEPTION 'Cost per player must be between 0 and 5000';
    END IF;
    IF round(NEW.cost_per_player, 2) <> NEW.cost_per_player THEN
      RAISE EXCEPTION 'Cost per player can have at most 2 decimals';
    END IF;
  END IF;

  NEW.area := btrim(NEW.area);
  NEW.city := btrim(NEW.city);
  NEW.venue_name := nullif(btrim(coalesce(NEW.venue_name, '')), '');
  NEW.note := nullif(btrim(coalesce(NEW.note, '')), '');

  IF char_length(NEW.area) < 2 OR char_length(NEW.area) > 80 THEN
    RAISE EXCEPTION 'Area must be between 2 and 80 characters';
  END IF;
  IF char_length(NEW.city) < 2 OR char_length(NEW.city) > 80 THEN
    RAISE EXCEPTION 'City must be between 2 and 80 characters';
  END IF;
  IF NEW.venue_name IS NOT NULL AND char_length(NEW.venue_name) > 120 THEN
    RAISE EXCEPTION 'Venue name must be 120 characters or less';
  END IF;
  IF NEW.note IS NOT NULL AND char_length(NEW.note) > 500 THEN
    RAISE EXCEPTION 'Note must be 500 characters or less';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_match_payload_trigger
BEFORE INSERT OR UPDATE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.validate_match_payload();

-- 4. Rate limit match creation per host.
CREATE OR REPLACE FUNCTION public.rate_limit_match_creation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  recent integer;
BEGIN
  SELECT count(*) INTO recent
  FROM public.matches
  WHERE host_id = NEW.host_id AND created_at > now() - interval '1 hour';

  IF recent >= 10 THEN
    RAISE EXCEPTION 'You have created too many matches in the last hour. Try again later.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER rate_limit_match_creation_trigger
BEFORE INSERT ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.rate_limit_match_creation();

-- 5. Rate limit joins per player.
CREATE OR REPLACE FUNCTION public.rate_limit_match_join()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  recent integer;
BEGIN
  IF NEW.is_host THEN
    RETURN NEW;
  END IF;
  SELECT count(*) INTO recent
  FROM public.match_participants
  WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';

  IF recent >= 20 THEN
    RAISE EXCEPTION 'You have joined too many matches in the last hour. Try again later.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER rate_limit_match_join_trigger
BEFORE INSERT ON public.match_participants
FOR EACH ROW EXECUTE FUNCTION public.rate_limit_match_join();

-- 6. Bio length validation on profiles.
CREATE OR REPLACE FUNCTION public.validate_profile_payload()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.full_name := btrim(coalesce(NEW.full_name, ''));
  NEW.city := btrim(coalesce(NEW.city, ''));
  NEW.bio := nullif(btrim(coalesce(NEW.bio, '')), '');

  IF char_length(NEW.full_name) > 80 THEN
    RAISE EXCEPTION 'Name must be 80 characters or less';
  END IF;
  IF char_length(NEW.city) > 80 THEN
    RAISE EXCEPTION 'City must be 80 characters or less';
  END IF;
  IF NEW.bio IS NOT NULL AND char_length(NEW.bio) > 300 THEN
    RAISE EXCEPTION 'Bio must be 300 characters or less';
  END IF;
  IF NEW.date_of_birth IS NOT NULL
     AND (NEW.date_of_birth > current_date OR NEW.date_of_birth < current_date - interval '120 years') THEN
    RAISE EXCEPTION 'Enter a valid date of birth';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_profile_payload_trigger
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.validate_profile_payload();

-- 7. Match updates: schedule, capacity and status integrity.
--    Engine-driven status changes flag themselves so host-facing rules stay strict.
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
    PERFORM set_config('app.match_engine', 'on', true);
    UPDATE public.matches
      SET status = CASE WHEN taken >= needed THEN 'full' ELSE 'open' END
      WHERE id = target;
    PERFORM set_config('app.match_engine', 'off', true);
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_match_result_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  next_status text;
  note_title text;
  note_body text;
BEGIN
  IF NEW.status = 'pending' THEN
    next_status := 'awaiting_confirmation';
    actor := NEW.submitted_by;
    note_title := 'Result waiting for your confirmation';
    note_body := 'A result was submitted for your badminton match. Confirm or dispute it.';
  ELSIF NEW.status = 'confirmed' THEN
    next_status := 'completed';
    actor := NEW.confirmed_by;
    note_title := 'Result confirmed';
    note_body := 'The result of your badminton match was confirmed and ratings were updated.';
  ELSE
    next_status := 'disputed';
    actor := NEW.disputed_by;
    note_title := 'Result disputed';
    note_body := 'The result of your badminton match was disputed and is pending review.';
  END IF;

  PERFORM set_config('app.match_engine', 'on', true);
  UPDATE public.matches SET status = next_status WHERE id = NEW.match_id;
  PERFORM set_config('app.match_engine', 'off', true);

  IF NEW.status = 'confirmed' THEN
    PERFORM public.apply_match_ratings(NEW.match_id);
  END IF;

  INSERT INTO public.notifications (user_id, match_id, type, title, body)
  SELECT mp.user_id, NEW.match_id, 'result_' || NEW.status, note_title, note_body
  FROM public.match_participants mp
  WHERE mp.match_id = NEW.match_id AND mp.user_id IS DISTINCT FROM actor;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_match_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  engine boolean := coalesce(current_setting('app.match_engine', true), 'off') = 'on';
  taken integer;
BEGIN
  IF NEW.status NOT IN ('open','full','cancelled','completed','awaiting_confirmation','disputed') THEN
    RAISE EXCEPTION 'Invalid match status';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled match cannot be reopened';
  END IF;

  -- Immutable ownership / sport.
  NEW.id := OLD.id;
  NEW.host_id := OLD.host_id;
  NEW.sport_id := OLD.sport_id;
  NEW.created_at := OLD.created_at;

  IF NOT engine THEN
    -- A client may only cancel; every other lifecycle state is engine-owned.
    IF NEW.status <> OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Match status is managed automatically';
    END IF;

    IF OLD.status IN ('completed','awaiting_confirmation','disputed')
       AND (NEW.match_date <> OLD.match_date OR NEW.start_time <> OLD.start_time
            OR NEW.format <> OLD.format OR NEW.players_needed <> OLD.players_needed
            OR NEW.cost_per_player IS DISTINCT FROM OLD.cost_per_player) THEN
      RAISE EXCEPTION 'A played match can no longer be edited';
    END IF;

    IF (NEW.match_date <> OLD.match_date OR NEW.start_time <> OLD.start_time)
       AND (NEW.match_date + NEW.start_time) < (now() AT TIME ZONE 'Asia/Kolkata') - interval '5 minutes' THEN
      RAISE EXCEPTION 'Match cannot be scheduled in the past';
    END IF;

    SELECT count(*) INTO taken FROM public.match_participants WHERE match_id = OLD.id;
    IF NEW.players_needed < taken THEN
      RAISE EXCEPTION 'Players already joined: capacity cannot be reduced below %', taken;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;