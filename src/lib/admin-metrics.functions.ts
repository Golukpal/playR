import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Product metrics for the internal admin dashboard.
 *
 * The underlying `admin_product_metrics` helper is a SECURITY DEFINER function
 * that reads across every player's data, so signed-in users are not allowed to
 * call it directly. This server function verifies the caller holds the admin
 * role (through their own RLS-scoped session, never through the client) before
 * running the helper with server credentials.
 */
export const getProductMetrics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days: number }) => ({
    days: Math.min(Math.max(Math.trunc(Number(input?.days) || 30), 1), 365),
  }))
  .handler(async ({ data, context }) => {
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError || !role) {
      throw new Error("Admins only");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: metrics, error } = await supabaseAdmin.rpc("admin_product_metrics", {
      _days: data.days,
      _actor: context.userId,
    });

    if (error) {
      console.error("admin_product_metrics failed", error);
      throw new Error("Could not load product metrics");
    }

    return metrics;
  });
