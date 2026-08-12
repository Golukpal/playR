-- Skill ranking helper
CREATE OR REPLACE FUNCTION public.skill_rank(_level text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE lower(coalesce(_level, 'beginner'))
    WHEN 'beginner' THEN 1
    WHEN 'intermediate' THEN 2
    WHEN 'advanced' THEN 3
    ELSE 1
  END
$$;

-- Atomic join validation: locks the match row so concurrent joins serialize
CREATE OR REPLACE FUNCTION public.validate_match_join()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  m public.matches;
  taken integer;
  player_level text;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id = NEW.match_id FOR UPDATE;
  IF m.id IS NULL THEN
    RAISE EXCEPTION 'Match not found';
  END IF;
  IF m.status = 'cancelled' THEN
    RAISE EXCEPTION 'This match was cancelled by the host';
  END IF;
  IF m.status = 'completed' THEN
    RAISE EXCEPTION 'This match is no longer open';
  END IF;
  IF NOT NEW.is_host AND (m.match_date + m.start_time) < (now() AT TIME ZONE 'Asia/Kolkata') THEN
    RAISE EXCEPTION 'This match has already started';
  END IF;

  IF NOT NEW.is_host AND m.skill_level <> 'any' THEN
    SELECT psp.skill_level INTO player_level
    FROM public.player_sport_profiles psp
    WHERE psp.user_id = NEW.user_id AND psp.sport_id = m.sport_id
    LIMIT 1;

    IF public.skill_rank(player_level) < public.skill_rank(m.skill_level) THEN
      RAISE EXCEPTION 'This match is for % players. Update your level to join.', m.skill_level;
    END IF;
  END IF;

  SELECT count(*) INTO taken FROM public.match_participants WHERE match_id = NEW.match_id;
  IF taken >= m.players_needed THEN
    RAISE EXCEPTION 'This match is already full';
  END IF;
  RETURN NEW;
END;
$function$;

-- Keep cancelled/completed statuses sticky when participants change
CREATE OR REPLACE FUNCTION public.sync_match_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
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
$function$;

-- Hosts may only move a match between valid statuses
CREATE OR REPLACE FUNCTION public.validate_match_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  IF NEW.status NOT IN ('open','full','cancelled','completed') THEN
    RAISE EXCEPTION 'Invalid match status';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled match cannot be reopened';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS validate_match_status_change_trigger ON public.matches;
CREATE TRIGGER validate_match_status_change_trigger
BEFORE UPDATE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.validate_match_status_change();
