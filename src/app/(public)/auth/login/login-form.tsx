"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { signIn } from "@/lib/auth-client";
import { getSafeCallbackUrl } from "@/lib/utils/safe-redirect";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";

type FormState = "idle" | "loading" | "error";

export function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = getSafeCallbackUrl(searchParams.get("callbackUrl"));
  const resetSucceeded = searchParams.get("reset") === "success";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formState, setFormState] = useState<FormState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormState("loading");
    setErrorMessage(null);

    try {
      const result = await signIn.email({
        email,
        password,
        callbackURL: callbackUrl,
      });

      if (result.error) {
        setFormState("error");
        setErrorMessage(
          result.error.message ?? "Innlogging feilet. Sjekk e-post og passord.",
        );
        return;
      }

      // Use window.location for dynamic callback URLs from search params
      window.location.href = callbackUrl;
    } catch {
      setFormState("error");
      setErrorMessage("Noe gikk galt. Vennligst prøv igjen.");
    }
  }

  return (
    <main className="page-shell">
      <div className="page-padding flex min-h-[70vh] items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-2">
            <CardTitle className="font-display text-2xl font-bold text-foreground">
              Logg inn
            </CardTitle>
            <CardDescription>
              Logg inn med e-post og passord for å administrere dine
              turneringer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {resetSucceeded ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    Passordet er oppdatert. Du kan nå logge inn med ditt nye
                    passord.
                  </span>
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="email">E-post</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="din@epost.no"
                  disabled={formState === "loading"}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password">Passord</Label>
                  <Link
                    href={
                      (email.trim()
                        ? `/auth/forgot-password?email=${encodeURIComponent(email.trim())}`
                        : "/auth/forgot-password") as Route
                    }
                    className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Glemt passord?
                  </Link>
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ditt passord"
                  disabled={formState === "loading"}
                />
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={formState === "loading"}
              >
                {formState === "loading" ? "Logger inn..." : "Logg inn"}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Har du ikke konto?{" "}
                <Link
                  href="/auth/signup"
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Opprett konto
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
