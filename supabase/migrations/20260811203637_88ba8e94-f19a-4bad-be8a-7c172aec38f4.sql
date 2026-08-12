-- Allow the new match lifecycle states
CREATE OR REPLACE FUNCTION public.validate_match_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status NOT IN ('open','full','cancelled','completed','awaiting_confirmation','disputed') THEN
    RAISE EXCEPTION 'Invalid match status';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled match cannot be reopened';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TABLE public.match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL UNIQUE REFERENCES public.matches(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team_a uuid[] NOT NULL,
  team_b uuid[] NOT NULL,
  games jsonb NOT NULL,
  winner_team text NOT NULL DEFAULT 'a',
  status text NOT NULL DEFAULT 'pending',
  confirmed_by uuid,
  confirmed_at timestamptz,
  disputed_by uuid,
  disputed_at timestamptz,
  dispute_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.match_results TO authenticated;
GRANT ALL ON public.match_results TO service_role;

ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Results are viewable by signed in users"
  ON public.match_results FOR SELECT TO authenticated USING (true);

CREATE POLICY "Participants can record a result"
  ON public.match_results FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = submitted_by
    AND EXISTS (
      SELECT 1 FROM public.match_participants mp
      WHERE mp.match_id = match_results.match_id AND mp.user_id = auth.uid()
    )
  );

CREATE POLICY "Participants can respond to a result"
  ON public.match_results FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.match_participants mp
      WHERE mp.match_id = match_results.match_id AND mp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.match_participants mp
      WHERE mp.match_id = match_results.match_id AND mp.user_id = auth.uid()
    )
  );

CREATE TRIGGER update_match_results_updated_at
  BEFORE UPDATE ON public.match_results
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Validate a newly submitted result and derive the winner from games won
CREATE OR REPLACE FUNCTION public.validate_match_result_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  m public.matches;
  per_side integer;
  a_wins integer := 0;
  b_wins integer := 0;
  total integer;
  idx integer;
  sa integer;
  sb integer;
  member uuid;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id = NEW.match_id;
  IF m.id IS NULL THEN
    RAISE EXCEPTION 'Match not found';
  END IF;
  IF m.status = 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled match cannot have a result';
  END IF;
  IF (m.match_date + m.start_time) > (now() AT TIME ZONE 'Asia/Kolkata') THEN
    RAISE EXCEPTION 'You can record the result once the match has started';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.match_participants
    WHERE match_id = NEW.match_id AND user_id = NEW.submitted_by
  ) THEN
    RAISE EXCEPTION 'Only players in this match can record the result';
  END IF;

  per_side := CASE WHEN m.format = 'singles' THEN 1 ELSE 2 END;
  IF coalesce(array_length(NEW.team_a, 1), 0) <> per_side
     OR coalesce(array_length(NEW.team_b, 1), 0) <> per_side THEN
    RAISE EXCEPTION 'Each side needs exactly % player(s)', per_side;
  END IF;

  FOREACH member IN ARRAY (NEW.team_a || NEW.team_b) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.match_participants
      WHERE match_id = NEW.match_id AND user_id = member
    ) THEN
      RAISE EXCEPTION 'Every selected player must be a participant of this match';
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM unnest(NEW.team_a) x WHERE x = ANY(NEW.team_b)) THEN
    RAISE EXCEPTION 'A player cannot be on both sides';
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(NEW.team_a || NEW.team_b) x) <> per_side * 2 THEN
    RAISE EXCEPTION 'A player cannot be selected twice';
  END IF;

  total := jsonb_array_length(NEW.games);
  IF total IS NULL OR total < 1 OR total > 3 THEN
    RAISE EXCEPTION 'Enter between 1 and 3 games';
  END IF;

  FOR idx IN 0..total - 1 LOOP
    sa := (NEW.games -> idx ->> 'a')::integer;
    sb := (NEW.games -> idx ->> 'b')::integer;
    IF sa IS NULL OR sb IS NULL OR sa < 0 OR sb < 0 OR sa > 30 OR sb > 30 THEN
      RAISE EXCEPTION 'Game scores must be between 0 and 30';
    END IF;
    IF sa = sb THEN
      RAISE EXCEPTION 'A badminton game cannot end level';
    END IF;
    IF greatest(sa, sb) < 21 THEN
      RAISE EXCEPTION 'A game is won at 21 points or more';
    END IF;
    IF sa > sb THEN a_wins := a_wins + 1; ELSE b_wins := b_wins + 1; END IF;
  END LOOP;

  IF a_wins = b_wins THEN
    RAISE EXCEPTION 'The games must produce a single winner';
  END IF;

  NEW.winner_team := CASE WHEN a_wins > b_wins THEN 'a' ELSE 'b' END;
  NEW.status := 'pending';
  NEW.confirmed_by := NULL;
  NEW.confirmed_at := NULL;
  NEW.disputed_by := NULL;
  NEW.disputed_at := NULL;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER validate_match_result_insert_trigger
  BEFORE INSERT ON public.match_results
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_result_insert();

-- Only the opposing side may confirm or dispute, and only while pending
CREATE OR REPLACE FUNCTION public.validate_match_result_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid := auth.uid();
  opponents uuid[];
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'This result is already % and can no longer be changed', OLD.status;
  END IF;
  IF NEW.status NOT IN ('confirmed','disputed') THEN
    RAISE EXCEPTION 'A pending result can only be confirmed or disputed';
  END IF;

  opponents := CASE WHEN OLD.submitted_by = ANY(OLD.team_a) THEN OLD.team_b ELSE OLD.team_a END;
  IF actor IS NULL OR NOT (actor = ANY(opponents)) THEN
    RAISE EXCEPTION 'Only the opposing side can confirm or dispute this result';
  END IF;

  -- Scores and sides are immutable after submission
  NEW.match_id := OLD.match_id;
  NEW.submitted_by := OLD.submitted_by;
  NEW.team_a := OLD.team_a;
  NEW.team_b := OLD.team_b;
  NEW.games := OLD.games;
  NEW.winner_team := OLD.winner_team;

  IF NEW.status = 'confirmed' THEN
    NEW.confirmed_by := actor;
    NEW.confirmed_at := now();
    NEW.disputed_by := NULL;
    NEW.disputed_at := NULL;
    NEW.dispute_reason := NULL;
  ELSE
    NEW.disputed_by := actor;
    NEW.disputed_at := now();
    NEW.confirmed_by := NULL;
    NEW.confirmed_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER validate_match_result_update_trigger
  BEFORE UPDATE ON public.match_results
  FOR EACH ROW EXECUTE FUNCTION public.validate_match_result_update();

-- Notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  match_id uuid REFERENCES public.matches(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

-- Keep match status in sync with the result and notify the other players
CREATE OR REPLACE FUNCTION public.sync_match_result_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    note_body := 'The result of your badminton match was confirmed.';
  ELSE
    next_status := 'disputed';
    actor := NEW.disputed_by;
    note_title := 'Result disputed';
    note_body := 'The result of your badminton match was disputed and is pending review.';
  END IF;

  UPDATE public.matches SET status = next_status WHERE id = NEW.match_id;

  INSERT INTO public.notifications (user_id, match_id, type, title, body)
  SELECT mp.user_id, NEW.match_id, 'result_' || NEW.status, note_title, note_body
  FROM public.match_participants mp
  WHERE mp.match_id = NEW.match_id AND mp.user_id IS DISTINCT FROM actor;

  RETURN NULL;
END;
$function$;

CREATE TRIGGER sync_match_result_state_trigger
  AFTER INSERT OR UPDATE ON public.match_results
  FOR EACH ROW EXECUTE FUNCTION public.sync_match_result_state();