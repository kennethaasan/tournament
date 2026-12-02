"use client";

import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { resetPassword } from "@/lib/auth-client";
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

type FormState = "idle" | "loading" | "success" | "error";

function translateResetError(code?: string, message?: string): string {
  const normalized = (code ?? message ?? "").toUpperCase();
  if (normalized.includes("INVALID_TOKEN")) {
    return "Lenken for tilbakestilling av passord er ugyldig eller utløpt. Be om en ny lenke.";
  }
  if (normalized.includes("PASSWORD_TOO_SHORT")) {
    return "Passordet må være minst 8 tegn.";
  }
  if (normalized.includes("PASSWORD_TOO_LONG")) {
    return "Passordet er for langt (maks 128 tegn).";
  }
  return message || "Kunne ikke oppdatere passordet. Prøv igjen.";
}

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const urlError = searchParams.get("error")?.trim() ?? "";
  const isInvalidToken = !token || urlError.toUpperCase() === "INVALID_TOKEN";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formState, setFormState] = useState<FormState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (newPassword.length < 8) {
      setFormState("error");
      setErrorMessage("Passordet må være minst 8 tegn.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormState("error");
      setErrorMessage("Passordene stemmer ikke overens.");
      return;
    }

    setFormState("loading");

    try {
      const result = await resetPassword({
        newPassword,
        token,
      });

      if (result.error) {
        setFormState("error");
        setErrorMessage(
          translateResetError(result.error.code, result.error.message),
        );
        return;
      }

      setFormState("success");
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
              {formState === "success"
                ? "Passordet er oppdatert"
                : isInvalidToken
                  ? "Ugyldig eller utløpt lenke"
                  : "Velg nytt passord"}
            </CardTitle>
            <CardDescription>
              {formState === "success"
                ? "Du kan nå logge inn med ditt nye passord."
                : isInvalidToken
                  ? "Lenken for tilbakestilling av passord er ikke lenger gyldig."
                  : "Skriv inn et nytt passord på minst 8 tegn for kontoen din."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {formState === "success" ? (
              <div className="space-y-5">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3.5 text-sm text-emerald-900 dark:text-emerald-200"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed">
                    Ditt nye passord er lagret. Alle tidligere innlogginger er
                    logget ut av sikkerhetshensyn.
                  </p>
                </div>

                <Button asChild className="w-full">
                  <Link href={"/auth/login?reset=success" as Route}>
                    Gå til innlogging
                  </Link>
                </Button>
              </div>
            ) : isInvalidToken ? (
              <div className="space-y-5">
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Tilbakestillingslenken er ugyldig, allerede brukt eller har
                    utløpt (gyldig i 1 time). Be om en ny lenke for å sette nytt
                    passord.
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <Button asChild className="w-full">
                    <Link href="/auth/forgot-password">Be om ny lenke</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href="/auth/login">Tilbake til innlogging</Link>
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
                  <Label htmlFor="new-password">Nytt passord</Label>
                  <Input
                    id="new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minst 8 tegn"
                    disabled={formState === "loading"}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Bekreft nytt passord</Label>
                  <Input
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Gjenta nytt passord"
                    disabled={formState === "loading"}
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={formState === "loading"}
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  {formState === "loading"
                    ? "Lagrer nytt passord..."
                    : "Lagre nytt passord"}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  <Link
                    href="/auth/login"
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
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
