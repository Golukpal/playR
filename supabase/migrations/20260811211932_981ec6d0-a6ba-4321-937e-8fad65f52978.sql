REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;

REVOKE ALL ON FUNCTION public.admin_product_metrics(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_product_metrics(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_product_metrics(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_product_metrics(integer) TO service_role;