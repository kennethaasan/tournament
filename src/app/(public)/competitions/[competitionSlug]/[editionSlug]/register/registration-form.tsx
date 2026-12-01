"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  type PublicRegistrationInfo,
  type PublicRegistrationResponse,
  setAccountPassword,
  submitPublicRegistration,
} from "@/lib/api/registration-client";
import { signOut } from "@/lib/auth-client";
import { ProblemError } from "@/lib/errors/problem";
import { extractMarkdownSummary } from "@/lib/utils/markdown";
import { Badge } from "@/ui/components/badge";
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

type AuthenticatedUserSummary = {
  email: string;
  name: string;
};

type PublicRegistrationFormProps = {
  info: PublicRegistrationInfo;
  initialUser: AuthenticatedUserSummary | null;
};

const FORMAT_LABELS: Record<
  PublicRegistrationInfo["edition"]["format"],
  string
> = {
  round_robin: "Seriespill",
  knockout: "Sluttspill",
  hybrid: "Kombinasjon",
};

function formatDateTime(
  isoString: string | null | undefined,
  timeZone: string,
): string | null {
  if (!isoString) {
    return null;
  }

  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("nb-NO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function PublicRegistrationForm({
  info,
  initialUser,
}: PublicRegistrationFormProps) {
  const router = useRouter();
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const [currentUser, setCurrentUser] =
    useState<AuthenticatedUserSummary | null>(initialUser);
  const [registeredEntries, setRegisteredEntries] = useState(
    info.entries ?? [],
  );
  const [teamName, setTeamName] = useState("");
  const [contactName, setContactName] = useState(initialUser?.name ?? "");
  const [contactEmail, setContactEmail] = useState(initialUser?.email ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [password, setPassword] = useState("");
  const [requiresPassword, setRequiresPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PublicRegistrationResponse | null>(null);

  // Post-registration optional password setup for auto-created accounts
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (requiresPassword) {
      passwordInputRef.current?.focus();
    }
  }, [requiresPassword]);

  const { competition, edition } = info;
  const opensAtLabel = formatDateTime(
    edition.registration_window.opens_at,
    edition.timezone,
  );
  const closesAtLabel = formatDateTime(
    edition.registration_window.closes_at,
    edition.timezone,
  );
  const startsAtLabel = formatDateTime(edition.starts_at, edition.timezone);

  const isOpen = edition.registration_status === "open";
  const competitionSummary = extractMarkdownSummary(
    competition.description,
    240,
  );
  const competitionHref = `/competitions/${competition.slug}` as Route;
  const scoreboardHref =
    `/competitions/${competition.slug}/${edition.slug}/scoreboard` as Route;
  const rulesHref =
    `/competitions/${competition.slug}/${edition.slug}/rules` as Route;

  async function handleSignOut() {
    setIsSigningOut(true);
    setErrorMessage(null);
    try {
      await signOut();
      setCurrentUser(null);
      setContactEmail("");
      setContactName("");
      setPassword("");
      setRequiresPassword(false);
      router.refresh();
    } catch {
      setErrorMessage("Kunne ikke logge ut. Prøv igjen.");
    } finally {
      setIsSigningOut(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await submitPublicRegistration(
        competition.slug,
        edition.slug,
        {
          team_name: teamName.trim(),
          contact_name: contactName.trim() || null,
          contact_email: contactEmail.trim(),
          contact_phone: contactPhone.trim() || null,
          notes: notes.trim() || null,
          password: requiresPassword && password ? password : null,
        },
      );

      setResult(response);
      setRegisteredEntries((prev) => {
        if (prev.some((entry) => entry.id === response.entry.id)) {
          return prev;
        }
        return [
          ...prev,
          {
            id: response.entry.id,
            team_name: response.team.name,
            status:
              response.entry.status === "approved"
                ? ("approved" as const)
                : ("pending" as const),
            submitted_at: response.entry.submitted_at,
          },
        ].sort((a, b) => a.team_name.localeCompare(b.team_name, "nb-NO"));
      });
      router.refresh();
    } catch (error) {
      if (error instanceof ProblemError) {
        const meta = error.problem.meta as Record<string, unknown> | undefined;
        if (meta?.requires_password === true) {
          setRequiresPassword(true);
        }
        setErrorMessage(
          error.problem.detail ??
            error.problem.title ??
            "Kunne ikke sende inn påmeldingen. Prøv igjen.",
        );
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Noe gikk galt. Prøv igjen.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError("Passordet må være minst 8 tegn.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordError("Passordene stemmer ikke overens.");
      return;
    }

    setPasswordSaving(true);
    try {
      await setAccountPassword(newPassword);
      setPasswordSaved(true);
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (error) {
      if (error instanceof ProblemError) {
        setPasswordError(
          error.problem.detail ??
            error.problem.title ??
            "Kunne ikke lagre passordet.",
        );
      } else {
        setPasswordError("Kunne ikke lagre passordet. Prøv igjen.");
      }
    } finally {
      setPasswordSaving(false);
    }
  }

  if (result) {
    return (
      <main className="page-shell">
        <div className="page-padding mx-auto max-w-2xl space-y-6">
          <Card className="border-emerald-500/30 bg-card/85 shadow-lg">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent" className="uppercase tracking-[0.2em]">
                  Påmelding sendt
                </Badge>
                <Badge variant="outline">Avventer godkjenning</Badge>
              </div>
              <CardTitle className="text-2xl text-foreground">
                {result.team.name} er påmeldt {edition.label}!
              </CardTitle>
              <CardDescription className="text-base">
                Påmeldingen er registrert og sendt til arrangøren for
                godkjenning. Du er allerede logget inn som lagleder for{" "}
                <strong className="text-foreground">{result.team.name}</strong>{" "}
                ({result.account.email}) og kan legge inn spillertroppen med en
                gang.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href={result.dashboard_urls.squad as Route}>
                    Administrer spillertropp
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href={result.dashboard_urls.roster as Route}>
                    Administrer stall
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="lg">
                  <Link href={result.dashboard_urls.dashboard as Route}>
                    Gå til dashbordet
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {result.account.created && !result.account.has_custom_password ? (
            <Card className="border-border/70 bg-card/80">
              <CardHeader className="space-y-2">
                <CardTitle className="text-lg text-foreground">
                  Velg passord for senere innlogging (valgfritt)
                </CardTitle>
                <CardDescription>
                  Vi opprettet automatisk en konto for{" "}
                  <strong className="text-foreground">
                    {result.account.email}
                  </strong>{" "}
                  og logget deg inn på denne enheten. Hvis du vil kunne logge
                  inn fra andre enheter senere, kan du velge et passord nå.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {passwordSaved ? (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200"
                  >
                    Passordet er lagret! Du kan nå logge inn med{" "}
                    <strong>{result.account.email}</strong> og passordet ditt
                    fra hvilken som helst enhet.
                  </div>
                ) : (
                  <form onSubmit={handleSetPassword} className="space-y-4">
                    {passwordError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                      >
                        {passwordError}
                      </div>
                    ) : null}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="new-password">Nytt passord</Label>
                        <Input
                          id="new-password"
                          type="password"
                          autoComplete="new-password"
                          minLength={8}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minst 8 tegn"
                          disabled={passwordSaving}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="confirm-new-password">
                          Bekreft passord
                        </Label>
                        <Input
                          id="confirm-new-password"
                          type="password"
                          autoComplete="new-password"
                          minLength={8}
                          required
                          value={confirmNewPassword}
                          onChange={(e) =>
                            setConfirmNewPassword(e.target.value)
                          }
                          placeholder="Gjenta passordet"
                          disabled={passwordSaving}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={passwordSaving}
                    >
                      {passwordSaving ? "Lagrer passord..." : "Lagre passord"}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <div className="page-padding mx-auto max-w-2xl space-y-6">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent" className="uppercase tracking-[0.2em]">
              {competition.name}
            </Badge>
            <Badge variant="outline">{FORMAT_LABELS[edition.format]}</Badge>
            <RegistrationStatusBadge status={edition.registration_status} />
          </div>
          <h1 className="text-3xl font-bold text-foreground sm:text-4xl">
            Påmelding til {edition.label}
          </h1>
          {competitionSummary ? (
            <p className="text-sm text-muted-foreground">
              {competitionSummary}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            {startsAtLabel ? (
              <span>
                Turneringsstart:{" "}
                <strong className="text-foreground">{startsAtLabel}</strong>
              </span>
            ) : null}
            {closesAtLabel ? (
              <span>
                Påmeldingsfrist:{" "}
                <strong className="text-foreground">{closesAtLabel}</strong>
              </span>
            ) : null}
            {edition.contact_email ? (
              <span>
                Kontakt:{" "}
                <a
                  href={`mailto:${edition.contact_email}`}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  {edition.contact_email}
                </a>
              </span>
            ) : null}
            {edition.contact_phone ? (
              <span>
                Telefon:{" "}
                <a
                  href={`tel:${edition.contact_phone}`}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  {edition.contact_phone}
                </a>
              </span>
            ) : null}
            <Link
              href={scoreboardHref}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Se turneringsside / scoreboard →
            </Link>
            {edition.has_rules ? (
              <Link
                href={rulesHref}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Les reglement →
              </Link>
            ) : null}
            <Link
              href={competitionHref}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Alle utgaver →
            </Link>
          </div>
        </header>

        {!isOpen ? (
          <Card className="border-border/70 bg-card/80">
            <CardHeader>
              <CardTitle className="text-xl text-foreground">
                {edition.registration_status === "not_open_yet"
                  ? "Påmeldingen har ikke åpnet ennå"
                  : edition.registration_status === "locked"
                    ? "Påmeldingen er låst"
                    : "Påmeldingen er stengt"}
              </CardTitle>
              <CardDescription className="text-base">
                {edition.registration_status === "not_open_yet" && opensAtLabel
                  ? `Påmeldingen åpner ${opensAtLabel}.`
                  : edition.registration_status === "closed" && closesAtLabel
                    ? `Påmeldingsfristen gikk ut ${closesAtLabel}.`
                    : "Arrangøren har stengt påmeldingen for denne utgaven."}
              </CardDescription>
            </CardHeader>
            {edition.contact_email || edition.contact_phone ? (
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">
                  Kontakt arrangøren ved spørsmål:
                </p>
                {edition.contact_email ? (
                  <p>
                    E-post:{" "}
                    <a
                      href={`mailto:${edition.contact_email}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {edition.contact_email}
                    </a>
                  </p>
                ) : null}
                {edition.contact_phone ? (
                  <p>Telefon: {edition.contact_phone}</p>
                ) : null}
              </CardContent>
            ) : null}
          </Card>
        ) : (
          <Card className="border-border/70 bg-card/85 shadow-lg">
            <CardHeader className="space-y-2">
              <CardTitle className="text-xl text-foreground">
                Meld på lag
              </CardTitle>
              <CardDescription>
                Fyll ut opplysningene under for å melde på laget ditt. Du får
                automatisk lagledertilgang slik at du kan legge inn og oppdatere
                spillertroppen selv.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {currentUser ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium text-foreground">
                      Innlogget som {currentUser.name || currentUser.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Laget knyttes til kontoen din ({currentUser.email}).
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSignOut}
                    disabled={isSigningOut || isSubmitting}
                  >
                    {isSigningOut ? "Logger ut..." : "Bytt konto"}
                  </Button>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4">
                {errorMessage ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                  >
                    {errorMessage}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <Label htmlFor="team-name">Lagnavn</Label>
                  <Input
                    id="team-name"
                    name="teamName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="F.eks. Vanvikan Oldboys"
                    disabled={isSubmitting}
                  />
                </div>

                {!currentUser ? (
                  <div className="space-y-2">
                    <Label htmlFor="contact-name">
                      Kontaktperson / lagleder
                    </Label>
                    <Input
                      id="contact-name"
                      name="contactName"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={160}
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Fullt navn"
                      disabled={isSubmitting}
                    />
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="contact-email">E-post</Label>
                    <Input
                      id="contact-email"
                      name="contactEmail"
                      type="email"
                      autoComplete="email"
                      required
                      maxLength={254}
                      value={contactEmail}
                      onChange={(e) => {
                        setContactEmail(e.target.value);
                        if (requiresPassword) {
                          setRequiresPassword(false);
                          setPassword("");
                        }
                      }}
                      placeholder="lagleder@epost.no"
                      disabled={isSubmitting}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contact-phone">Telefon (valgfritt)</Label>
                    <Input
                      id="contact-phone"
                      name="contactPhone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={40}
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+47 900 00 000"
                      disabled={isSubmitting}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="registration-notes">
                    Merknad til arrangør (valgfritt)
                  </Label>
                  <textarea
                    id="registration-notes"
                    name="notes"
                    rows={3}
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Eventuelle ønsker eller kommentarer til arrangøren"
                    disabled={isSubmitting}
                    className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>

                {requiresPassword && !currentUser ? (
                  <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                    <Label htmlFor="existing-account-password">
                      Passord for eksisterende konto
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      E-postadressen <strong>{contactEmail}</strong> er allerede
                      registrert. Skriv inn passordet ditt for å bekrefte og
                      knytte laget til kontoen din.
                    </p>
                    <Input
                      ref={passwordInputRef}
                      id="existing-account-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Skriv inn passordet ditt"
                      disabled={isSubmitting}
                    />
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? "Sender inn påmelding..."
                    : requiresPassword
                      ? "Bekreft passord og meld på lag"
                      : "Meld på lag"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className="border-border/70 bg-card/80">
          <CardHeader className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg text-foreground">
                Påmeldte lag
              </CardTitle>
              <Badge variant="outline">
                {registeredEntries.length}{" "}
                {registeredEntries.length === 1 ? "lag" : "lag"}
              </Badge>
            </div>
            <CardDescription>
              Oversikt over lag som har meldt seg på {edition.label}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {registeredEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Ingen lag er påmeldt ennå. Bli det første laget!
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {registeredEntries.map((entry, index) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm"
                  >
                    <span className="truncate font-medium text-foreground">
                      <span className="mr-2 text-xs text-muted-foreground">
                        {index + 1}.
                      </span>
                      {entry.team_name}
                    </span>
                    <Badge
                      variant={
                        entry.status === "approved" ? "accent" : "outline"
                      }
                      className="shrink-0 text-[11px]"
                    >
                      {entry.status === "approved" ? "Godkjent" : "Påmeldt"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function RegistrationStatusBadge({
  status,
}: {
  status: PublicRegistrationInfo["edition"]["registration_status"];
}) {
  if (status === "open") {
    return (
      <Badge
        variant="default"
        className="border-emerald-600/30 bg-emerald-600 text-white"
      >
        Påmelding åpen
      </Badge>
    );
  }
  if (status === "not_open_yet") {
    return <Badge variant="default">Åpner snart</Badge>;
  }
  if (status === "locked") {
    return (
      <Badge
        variant="outline"
        className="border-destructive/40 bg-destructive/10 text-destructive"
      >
        Påmelding låst
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-destructive/40 bg-destructive/10 text-destructive"
    >
      Påmelding stengt
    </Badge>
  );
}
