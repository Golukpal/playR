import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your Playr password" },
      {
        name: "description",
        content:
          "Forgot your Playr password? Enter your email and we'll send you a secure reset link.",
      },
      { property: "og:title", content: "Reset your Playr password" },
      {
        property: "og:description",
        content: "Request a password reset link for your Playr account.",
      },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const request = useMutation({
    mutationFn: async () => {
      const parsed = z.string().trim().email("Enter a valid email").safeParse(email);
      if (!parsed.success) throw new Error(parsed.error.issues[0]!.message);
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
    },
    onSuccess: () => setSent(true),
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <Card className="gap-4 rounded-3xl border-border bg-card p-6 shadow-card">
        <h1 className="text-3xl leading-none">Forgot password</h1>
        {sent ? (
          <p className="text-sm text-muted-foreground">
            If an account exists for <strong>{email}</strong>, a password reset link is on
            its way. Check your inbox.
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              request.mutate();
            }}
          >
            <p className="text-sm text-muted-foreground">
              Enter your email and we'll send you a reset link.
            </p>
            <div className="space-y-2">
              <Label htmlFor="fp-email">Email</Label>
              <Input
                id="fp-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              className="w-full rounded-full font-bold"
              disabled={request.isPending}
            >
              {request.isPending ? "Sending…" : "Send reset link"}
            </Button>
          </form>
        )}
        <p className="text-center text-sm">
          <Link to="/auth" className="text-primary hover:underline">
            Back to log in
          </Link>
        </p>
      </Card>
    </div>
  );
}
