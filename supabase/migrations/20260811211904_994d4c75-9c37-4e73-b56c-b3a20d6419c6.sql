-- 1. Roles (kept in their own table, never on profiles)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own roles" ON public.user_roles;
CREATE POLICY "Users can read their own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- 2. Product analytics events (no personal information)
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event text NOT NULL,
  match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT analytics_events_event_check CHECK (event IN (
    'signup_started',
    'signup_completed',
    'onboarding_completed',
    'profile_completed',
    'match_created',
    'match_viewed',
    'match_joined',
    'match_left',
    'match_cancelled',
    'match_completed',
    'result_submitted',
    'result_confirmed',
    'result_disputed',
    'leaderboard_viewed',
    'profile_viewed'
  )),
  CONSTRAINT analytics_events_props_object CHECK (jsonb_typeof(props) = 'object')
);

CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON public.analytics_events (created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_event_idx ON public.analytics_events (event, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_user_idx ON public.analytics_events (user_id, created_at DESC);

GRANT INSERT ON public.analytics_events TO anon;
GRANT SELECT, INSERT ON public.analytics_events TO authenticated;
GRANT ALL ON public.analytics_events TO service_role;

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Signed in players can record their own events" ON public.analytics_events;
CREATE POLICY "Signed in players can record their own events"
  ON public.analytics_events FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Visitors can record signup funnel events" ON public.analytics_events;
CREATE POLICY "Visitors can record signup funnel events"
  ON public.analytics_events FOR INSERT TO anon
  WITH CHECK (user_id IS NULL AND event IN ('signup_started', 'signup_completed'));

DROP POLICY IF EXISTS "Admins can read analytics events" ON public.analytics_events;
CREATE POLICY "Admins can read analytics events"
  ON public.analytics_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 3. Server-side hardening of the event payload: size cap, no personal fields,
--    and a per-account rate limit.
CREATE OR REPLACE FUNCTION public.validate_analytics_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  recent integer;
  forbidden text[] := ARRAY[
    'email', 'e_mail', 'full_name', 'name', 'phone', 'password',
    'date_of_birth', 'dob', 'bio', 'address', 'avatar_url'
  ];
  k text;
BEGIN
  NEW.created_at := now();

  IF jsonb_array_length(COALESCE(jsonb_path_query_array(NEW.props, '$.keyvalue()'), '[]'::jsonb)) > 8 THEN
    RAISE EXCEPTION 'Too many analytics properties';
  END IF;
  IF length(NEW.props::text) > 500 THEN
    RAISE EXCEPTION 'Analytics payload too large';
  END IF;

  FOREACH k IN ARRAY forbidden LOOP
    IF NEW.props ? k THEN
      RAISE EXCEPTION 'Analytics events must not carry personal information';
    END IF;
  END LOOP;

  IF NEW.user_id IS NOT NULL THEN
    SELECT count(*) INTO recent
    FROM public.analytics_events
    WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';
    IF recent >= 300 THEN
      RAISE EXCEPTION 'Too many analytics events, try again later';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_analytics_event_trigger ON public.analytics_events;
CREATE TRIGGER validate_analytics_event_trigger
  BEFORE INSERT ON public.analytics_events
  FOR EACH ROW EXECUTE FUNCTION public.validate_analytics_event();

-- 4. Admin-only aggregated product metrics
CREATE OR REPLACE FUNCTION public.admin_product_metrics(_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  win integer := least(greatest(COALESCE(_days, 30), 1), 365);
  since timestamptz;
  total_users integer;
  new_users integer;
  active_users integer;
  matches_created integer;
  matches_joined integer;
  completed_matches integer;
  submitted integer;
  confirmed integer;
  disputed integer;
  participations integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  since := now() - make_interval(days => win);

  SELECT count(*) INTO total_users FROM public.profiles;
  SELECT count(*) INTO new_users FROM public.profiles WHERE created_at >= since;

  SELECT count(DISTINCT user_id) INTO active_users
  FROM public.analytics_events
  WHERE created_at >= since AND user_id IS NOT NULL;

  SELECT count(*) INTO matches_created FROM public.matches WHERE created_at >= since;

  SELECT count(*) INTO matches_joined
  FROM public.match_participants
  WHERE created_at >= since AND is_host = false;

  SELECT count(*) INTO participations
  FROM public.match_participants
  WHERE created_at >= since;

  SELECT count(*) INTO completed_matches
  FROM public.match_results
  WHERE status = 'confirmed' AND COALESCE(confirmed_at, updated_at) >= since;

  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'confirmed'),
    count(*) FILTER (WHERE status = 'disputed')
  INTO submitted, confirmed, disputed
  FROM public.match_results
  WHERE created_at >= since;

  RETURN jsonb_build_object(
    'window_days', win,
    'since', since,
    'total_users', total_users,
    'new_users', new_users,
    'active_users', active_users,
    'matches_created', matches_created,
    'matches_joined', matches_joined,
    'completed_matches', completed_matches,
    'results_submitted', submitted,
    'results_confirmed', confirmed,
    'results_disputed', disputed,
    'confirmation_rate', CASE WHEN submitted > 0 THEN round(confirmed::numeric * 100 / submitted, 1) ELSE NULL END,
    'dispute_rate', CASE WHEN submitted > 0 THEN round(disputed::numeric * 100 / submitted, 1) ELSE NULL END,
    'avg_matches_per_active_player', CASE WHEN active_users > 0 THEN round(participations::numeric / active_users, 2) ELSE NULL END,
    'event_counts', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x ->> 'count')::int DESC)
      FROM (
        SELECT jsonb_build_object('event', event, 'count', count(*), 'users', count(DISTINCT user_id)) AS x
        FROM public.analytics_events
        WHERE created_at >= since
        GROUP BY event
      ) e
    ), '[]'::jsonb),
    'daily', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('day', d.day, 'events', d.events, 'users', d.users) ORDER BY d.day)
      FROM (
        SELECT date_trunc('day', created_at)::date AS day,
               count(*) AS events,
               count(DISTINCT user_id) AS users
        FROM public.analytics_events
        WHERE created_at >= since
        GROUP BY 1
      ) d
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_product_metrics(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_product_metrics(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_product_metrics(integer) TO service_role;