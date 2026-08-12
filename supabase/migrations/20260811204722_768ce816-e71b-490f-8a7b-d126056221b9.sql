CREATE TABLE public.rating_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sport_id uuid NOT NULL REFERENCES public.sports(id),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  previous_rating integer NOT NULL,
  new_rating integer NOT NULL,
  rating_change integer NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('win','loss')),
  k_factor integer NOT NULL DEFAULT 32,
  expected_score numeric(6,4) NOT NULL,
  team_avg_rating integer NOT NULL,
  opponent_avg_rating integer NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id)
);

GRANT SELECT ON public.rating_history TO authenticated;
GRANT ALL ON public.rating_history TO service_role;

ALTER TABLE public.rating_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Rating history is viewable by signed in users"
  ON public.rating_history FOR SELECT TO authenticated USING (true);

CREATE INDEX rating_history_user_idx ON public.rating_history (user_id, created_at DESC);

-- Only the rating engine may write rating / stat columns.
CREATE OR REPLACE FUNCTION public.protect_player_rating_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('app.rating_engine', true), 'off') <> 'on' THEN
    NEW.rating := OLD.rating;
    NEW.highest_rating := OLD.highest_rating;
    NEW.matches_played := OLD.matches_played;
    NEW.wins := OLD.wins;
    NEW.losses := OLD.losses;
    NEW.current_streak := OLD.current_streak;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_player_rating_columns_trigger
  BEFORE UPDATE ON public.player_sport_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_player_rating_columns();

-- Elo engine. Idempotent: a match can never be rated twice.
CREATE OR REPLACE FUNCTION public.apply_match_ratings(_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  k constant integer := 32;
  m public.matches;
  r public.match_results;
  avg_a numeric;
  avg_b numeric;
  player uuid;
  side text;
  own_avg numeric;
  opp_avg numeric;
  expected numeric;
  actual numeric;
  old_rating integer;
  next_rating integer;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id = _match_id FOR UPDATE;
  IF m.id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO r FROM public.match_results WHERE match_id = _match_id;
  IF r.id IS NULL OR r.status <> 'confirmed' THEN
    RETURN;
  END IF;

  -- Already rated: reprocessing must not change anything.
  IF EXISTS (SELECT 1 FROM public.rating_history WHERE match_id = _match_id) THEN
    RETURN;
  END IF;

  -- Make sure every player has a sport profile at the default rating.
  INSERT INTO public.player_sport_profiles (user_id, sport_id)
  SELECT u, m.sport_id
  FROM unnest(r.team_a || r.team_b) AS u
  WHERE NOT EXISTS (
    SELECT 1 FROM public.player_sport_profiles p
    WHERE p.user_id = u AND p.sport_id = m.sport_id
  );

  SELECT avg(p.rating) INTO avg_a
  FROM public.player_sport_profiles p
  WHERE p.sport_id = m.sport_id AND p.user_id = ANY(r.team_a);

  SELECT avg(p.rating) INTO avg_b
  FROM public.player_sport_profiles p
  WHERE p.sport_id = m.sport_id AND p.user_id = ANY(r.team_b);

  IF avg_a IS NULL OR avg_b IS NULL THEN
    RETURN;
  END IF;

  PERFORM set_config('app.rating_engine', 'on', true);

  FOREACH player IN ARRAY (r.team_a || r.team_b) LOOP
    side := CASE WHEN player = ANY(r.team_a) THEN 'a' ELSE 'b' END;
    own_avg := CASE WHEN side = 'a' THEN avg_a ELSE avg_b END;
    opp_avg := CASE WHEN side = 'a' THEN avg_b ELSE avg_a END;
    expected := 1 / (1 + power(10, (opp_avg - own_avg) / 400));
    actual := CASE WHEN side = r.winner_team THEN 1 ELSE 0 END;

    SELECT p.rating INTO old_rating
    FROM public.player_sport_profiles p
    WHERE p.user_id = player AND p.sport_id = m.sport_id;

    next_rating := greatest(0, round(old_rating + k * (actual - expected)))::integer;

    UPDATE public.player_sport_profiles p
      SET rating = next_rating,
          highest_rating = greatest(p.highest_rating, next_rating),
          matches_played = p.matches_played + 1,
          wins = p.wins + CASE WHEN actual = 1 THEN 1 ELSE 0 END,
          losses = p.losses + CASE WHEN actual = 1 THEN 0 ELSE 1 END,
          current_streak = CASE
            WHEN actual = 1 THEN greatest(p.current_streak, 0) + 1
            ELSE least(p.current_streak, 0) - 1
          END
      WHERE p.user_id = player AND p.sport_id = m.sport_id;

    INSERT INTO public.rating_history (
      user_id, sport_id, match_id, previous_rating, new_rating, rating_change,
      outcome, k_factor, expected_score, team_avg_rating, opponent_avg_rating
    ) VALUES (
      player, m.sport_id, _match_id, old_rating, next_rating, next_rating - old_rating,
      CASE WHEN actual = 1 THEN 'win' ELSE 'loss' END, k, round(expected, 4),
      round(own_avg)::integer, round(opp_avg)::integer
    ) ON CONFLICT (match_id, user_id) DO NOTHING;
  END LOOP;

  PERFORM set_config('app.rating_engine', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_match_ratings(uuid) FROM public, anon, authenticated;

-- Hook the engine into result confirmation.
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
    note_body := 'The result of your badminton match was confirmed and ratings were updated.';
  ELSE
    next_status := 'disputed';
    actor := NEW.disputed_by;
    note_title := 'Result disputed';
    note_body := 'The result of your badminton match was disputed and is pending review.';
  END IF;

  UPDATE public.matches SET status = next_status WHERE id = NEW.match_id;

  IF NEW.status = 'confirmed' THEN
    PERFORM public.apply_match_ratings(NEW.match_id);
  END IF;

  INSERT INTO public.notifications (user_id, match_id, type, title, body)
  SELECT mp.user_id, NEW.match_id, 'result_' || NEW.status, note_title, note_body
  FROM public.match_participants mp
  WHERE mp.match_id = NEW.match_id AND mp.user_id IS DISTINCT FROM actor;

  RETURN NULL;
END;
$function$;