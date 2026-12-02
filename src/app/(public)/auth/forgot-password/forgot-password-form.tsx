"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { requestPasswordReset } from "@/lib/auth-client";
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

type FormState = "idle" | "loading" | "sent" | "error";

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") ?? "";

  const [email, setEmail] = useState(initialEmail);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFormState("error");
      setErrorMessage("Skriv inn e-postadressen din.");
      return;
    }

    setFormState("loading");
    setErrorMessage(null);

    try {
      const redirectTo = `${window.location.origin}/auth/reset-password`;
      const result = await requestPasswordReset({
        email: trimmedEmail,
        redirectTo,
      });

      if (result.error) {
        setFormState("error");
        setErrorMessage(
          result.error.message ??
            "Kunne ikke sende tilbakestillingslenke. Prøv igjen.",
        );
        return;
      }

      setSubmittedEmail(trimmedEmail);
      setFormState("sent");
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
              {formState === "sent" ? "Sjekk e-posten din" : "Glemt passord"}
            </CardTitle>
            <CardDescription>
              {formState === "sent"
                ? "Følg lenken i e-posten for å velge et nytt passord."
                : "Skriv inn e-postadressen du brukte ved registrering, så sender vi en lenke for å tilbakestille passordet."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {formState === "sent" ? (
              <div className="space-y-5">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3.5 text-sm text-emerald-900 dark:text-emerald-200"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-semibold">Forespørsel mottatt</p>
                    <p className="text-xs leading-relaxed opacity-90">
                      Hvis det finnes en konto registrert på{" "}
                      <strong className="font-semibold">
                        {submittedEmail}
                      </strong>
                      , har vi sendt en lenke for tilbakestilling av passord.
                      Lenken er gyldig i 1 time. Husk å sjekke søppelpost dersom
                      du ikke finner e-posten.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button asChild className="w-full">
                    <Link href="/auth/login">Tilbake til innlogging</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setFormState("idle");
                      setErrorMessage(null);
                    }}
                  >
                    Bruk en annen e-postadresse
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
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

                <Button
                  type="submit"
                  className="w-full"
                  disabled={formState === "loading"}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {formState === "loading"
                    ? "Sender lenke..."
                    : "Send tilbakestillingslenke"}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  <Link
                    href="/auth/login"
                    className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Tilbake til innlogging
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
