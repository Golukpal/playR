import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/auth";
import { trackEvent, useTrackView } from "@/lib/analytics";

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  city: z.string().trim().min(2, "Enter your city").max(80),
  dateOfBirth: z.string().min(1, "Enter your date of birth"),
});

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined } => ({
    redirect: typeof search['redirect'] === "string" ? (search['redirect'] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in or join Playr — Badminton in Bhopal" },
      {
        name: "description",
        content:
          "Create your Playr account or sign in to find badminton games, join matches and track your skill rating in Bhopal.",
      },
      { property: "og:title", content: "Sign in or join Playr" },
      {
        property: "og:description",
        content: "Join Playr to find badminton games and players in Bhopal.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const next = safeRedirect(search.redirect);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-lime-gradient text-primary-foreground shadow-glow">
          <span className="font-display text-2xl leading-none">P</span>
        </span>
        <h1 className="mt-4 text-3xl leading-none">Welcome to Playr</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Badminton games, players and ratings in Bhopal.
        </p>
      </div>

      <Card className="rounded-3xl border-border bg-card p-5 shadow-card">
        <Tabs defaultValue="login">
          <TabsList className="grid w-full grid-cols-2 rounded-full">
            <TabsTrigger value="login" className="rounded-full">
              Log in
            </TabsTrigger>
            <TabsTrigger value="signup" className="rounded-full">
              Sign up
            </TabsTrigger>
          </TabsList>
          <TabsContent value="login" className="mt-5">
            <LoginForm next={next} />
          </TabsContent>
          <TabsContent value="signup" className="mt-5">
            <SignUpForm next={next} />
          </TabsContent>
        </Tabs>

        <div className="mt-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            or
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <GoogleButton next={next} />
      </Card>
    </div>
  );
}

function GoogleButton({ next }: { next: string }) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  return (
    <Button
      variant="secondary"
      className="mt-4 w-full rounded-full font-bold"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          sessionStorage.setItem("playr:next", next);
          const result = await lovable.auth.signInWithOAuth("google", {
            redirect_uri: window.location.origin,
          });
          if (result.error) {
            toast.error("Could not sign in with Google. Please try again.");
            return;
          }
          if (result.redirected) return;
          navigate({ to: next, replace: true });
        } finally {
          setLoading(false);
        }
      }}
    >
      Continue with Google
    </Button>
  );
}

function LoginForm({ next }: { next: string }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const login = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    },
    onSuccess: () => navigate({ to: next, replace: true }),
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        login.mutate();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="login-email">Email</Label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="login-password">Password</Label>
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        className="w-full rounded-full font-bold"
        disabled={login.isPending}
      >
        {login.isPending ? "Signing in…" : "Log in"}
      </Button>
      <p className="text-center text-sm">
        <Link to="/forgot-password" className="text-primary hover:underline">
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}

function SignUpForm({ next }: { next: string }) {
  const navigate = useNavigate();
  useTrackView("signup_started", { anonymous: true });
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
    city: "Bhopal",
    dateOfBirth: "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((prev) => ({ ...prev, [key]: e.target.value }));

  const signUp = useMutation({
    mutationFn: async () => {
      const parsed = signUpSchema.safeParse(values);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Please check your details");
      }
      const input = parsed.data;
      const { data, error } = await supabase.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            full_name: input.fullName,
            city: input.city,
            date_of_birth: input.dateOfBirth,
          },
        },
      });
      if (error) throw error;

      if (data.session && photo) {
        const ext = photo.name.split(".").pop() ?? "jpg";
        const path = `${data.session.user.id}/avatar.${ext}`;
        const upload = await supabase.storage
          .from("player-photos")
          .upload(path, photo, { upsert: true });
        if (!upload.error) {
          await supabase.from("profiles").update({ avatar_url: path }).eq("id", data.session.user.id);
        }
      }

      return Boolean(data.session);
    },
    onSuccess: (hasSession) => {
      trackEvent("signup_completed", {
        props: { needs_email_confirmation: !hasSession, method: "email" },
      });
      if (hasSession) {
        navigate({ to: "/onboarding", search: { next }, replace: true });
      } else {
        setEmailSent(true);
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (emailSent) {
    return (
      <div className="space-y-3 text-center">
        <h2 className="text-2xl leading-none">Check your email</h2>
        <p className="text-sm text-muted-foreground">
          We sent a confirmation link to <strong>{values.email}</strong>. Confirm your
          email to finish creating your Playr account.
        </p>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        signUp.mutate();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="signup-name">Full name</Label>
        <Input id="signup-name" required value={values.fullName} onChange={set("fullName")} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          type="email"
          autoComplete="email"
          required
          value={values.email}
          onChange={set("email")}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          required
          value={values.password}
          onChange={set("password")}
        />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="signup-city">City</Label>
          <Input id="signup-city" required value={values.city} onChange={set("city")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="signup-dob">Date of birth</Label>
          <Input
            id="signup-dob"
            type="date"
            required
            max={new Date().toISOString().slice(0, 10)}
            value={values.dateOfBirth}
            onChange={set("dateOfBirth")}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="signup-photo">Profile photo (optional)</Label>
        <Input
          id="signup-photo"
          type="file"
          accept="image/*"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
        />
      </div>
      <Button
        type="submit"
        className="w-full rounded-full font-bold"
        disabled={signUp.isPending}
      >
        {signUp.isPending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
