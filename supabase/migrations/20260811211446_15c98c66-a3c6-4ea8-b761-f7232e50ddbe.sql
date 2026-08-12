DROP POLICY IF EXISTS "Results are viewable by signed in users" ON public.match_results;

CREATE POLICY "Results are viewable by that match's players"
ON public.match_results
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.match_participants mp
    WHERE mp.match_id = match_results.match_id
      AND mp.user_id = auth.uid()
  )
);