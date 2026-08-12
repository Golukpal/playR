REVOKE ALL ON FUNCTION public.add_host_as_participant() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_match_join() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_match_schedule() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_match_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;