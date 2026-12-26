"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Phone, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import { toast } from "sonner";
import { apiClient, unwrapResponse } from "@/lib/api/client";
import {
  deleteEntry,
  type EntryReview,
  editionEntriesQueryKey,
  fetchEditionEntries,
  updateEntryStatus,
} from "@/lib/api/entries-client";
import { updateEditionScoreboard } from "@/lib/api/scoreboard-client";
import { translateEditionStatus } from "@/lib/utils/translations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/alert-dialog";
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

/**
 * Formats an ISO date string to a local datetime-local input value.
 * datetime-local inputs expect YYYY-MM-DDTHH:mm in local time.
 */
function toLocalDatetimeString(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

type EditionDashboardProps = {
  editionId: string;
};

type EditionData = {
  edition: {
    id: string;
    competition_id: string;
    competition_name?: string | null;
    competition_slug?: string | null;
    label: string;
    slug: string;
    format: string;
    timezone: string;
    status: string;
    registration_window: {
      opens_at: string | null;
      closes_at: string | null;
    };
    contact_email: string | null;
    contact_phone: string | null;
    scoreboard_rotation_seconds: number;
    scoreboard_modules: string[];
    entries_locked_at: string | null;
    starts_at: string | null;
    ruleset_notes: string | null;
    scoreboard_theme: {
      primary_color: string;
      secondary_color: string;
      background_image_url: string | null;
    };
    created_at: string;
    updated_at: string;
  };
  highlight: {
    message: string;
    expires_at: string;
    remaining_seconds: number;
  } | null;
};

const FORMATS = [
  { value: "round_robin", label: "Seriespill" },
  { value: "knockout", label: "Sluttspill" },
  { value: "hybrid", label: "Kombinasjon" },
];

const STATUSES = [
  { value: "draft", label: translateEditionStatus("draft") },
  { value: "published", label: translateEditionStatus("published") },
  { value: "archived", label: translateEditionStatus("archived") },
];

const TIMEZONES = [
  "Europe/Oslo",
  "Europe/Copenhagen",
  "Europe/Stockholm",
  "UTC",
];

type EditionHeaderProps = {
  editionId: string;
  pageTitle: string;
  pageDescription: string;
  edition?: EditionData["edition"];
};

export function EditionHeader({
  editionId,
  pageTitle,
  pageDescription,
  edition,
}: EditionHeaderProps) {
  const shouldFetchEdition = !edition?.competition_name;
  const editionQuery = useQuery({
    queryKey: editionQueryKey(editionId),
    queryFn: ({ signal }) => fetchEdition(editionId, signal),
    enabled: shouldFetchEdition,
  });
  const resolvedEdition = editionQuery.data?.edition ?? edition;
  const competitionName =
    resolvedEdition?.competition_name ??
    (editionQuery.isLoading && shouldFetchEdition
      ? "Laster..."
      : "Ukjent konkurranse");
  const editionLabel =
    resolvedEdition?.label ??
    (editionQuery.isLoading && shouldFetchEdition
      ? "Laster..."
      : "Ukjent utgave");

  return (
    <header className="space-y-2 border-b border-border pb-6">
      <p className="text-sm font-medium text-muted-foreground">
        {competitionName} · {editionLabel}
      </p>
      <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
        {pageTitle}
      </h1>
      <p className="max-w-[65ch] text-base text-muted-foreground">
        {pageDescription}
      </p>
    </header>
  );
}

function editionQueryKey(editionId: string) {
  return ["edition", editionId] as const;
}

async function fetchEdition(
  editionId: string,
  signal?: AbortSignal,
): Promise<EditionData> {
  const { data, error, response } = await apiClient.GET(
    "/api/editions/{edition_id}",
    {
      params: { path: { edition_id: editionId } },
      signal,
      credentials: "include",
    },
  );
  return unwrapResponse({ data, error, response }) as EditionData;
}

export function EditionDashboard({ editionId }: EditionDashboardProps) {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: editionQueryKey(editionId),
    queryFn: ({ signal }) => fetchEdition(editionId, signal),
  });

  if (isLoading) {
    return (
      <div className="space-y-8">
        <EditionHeader
          editionId={editionId}
          pageTitle="Administrasjon"
          pageDescription="Henter utgavedetaljer..."
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-8">
        <EditionHeader
          editionId={editionId}
          pageTitle="Administrasjon"
          pageDescription="Kunne ikke laste utgaven."
        />
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error instanceof Error ? error.message : "Ukjent feil"}
        </div>
      </div>
    );
  }

  const edition = data.edition;

  return (
    <div className="space-y-8">
      <EditionHeader
        editionId={editionId}
        edition={edition}
        pageTitle="Administrasjon"
        pageDescription="Administrer innstillinger, format og registrering for denne utgaven."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <EditionSettingsCard
          edition={edition}
          editionId={editionId}
          onUpdate={() =>
            queryClient.invalidateQueries({
              queryKey: editionQueryKey(editionId),
            })
          }
        />
        <RegistrationSettingsCard
          edition={edition}
          editionId={editionId}
          onUpdate={() =>
            queryClient.invalidateQueries({
              queryKey: editionQueryKey(editionId),
            })
          }
        />
      </div>

      <RegistrationLockCard
        editionId={editionId}
        entriesLockedAt={edition.entries_locked_at}
      />

      <RulesetNotesCard
        edition={edition}
        editionId={editionId}
        onUpdate={() =>
          queryClient.invalidateQueries({
            queryKey: editionQueryKey(editionId),
          })
        }
      />

      <RegistrationRequestsCard editionId={editionId} />

      <EditionStatusCard edition={edition} />
    </div>
  );
}

function EditionSettingsCard({
  edition,
  editionId,
  onUpdate,
}: {
  edition: EditionData["edition"];
  editionId: string;
  onUpdate: () => void;
}) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(edition.label);
  const [slug, setSlug] = useState(edition.slug);
  const [format, setFormat] = useState(edition.format);
  const [timezone, setTimezone] = useState(edition.timezone);
  const [status, setStatus] = useState(edition.status);

  // Sync state when edition prop changes (e.g., after refetch)
  useEffect(() => {
    if (!isEditing) {
      setLabel(edition.label);
      setSlug(edition.slug);
      setFormat(edition.format);
      setTimezone(edition.timezone);
      setStatus(edition.status);
    }
  }, [edition, isEditing]);

  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.PATCH(
        "/api/editions/{edition_id}",
        {
          params: { path: { edition_id: editionId } },
          body: {
            label,
            slug,
            format: format as "round_robin" | "knockout" | "hybrid",
            timezone,
            status: status as "draft" | "published" | "archived",
          },
          credentials: "include",
        },
      );
      return unwrapResponse({ data, error, response });
    },
    onSuccess: (updatedEditionData) => {
      const competitionSlug =
        updatedEditionData.edition.competition_slug ?? edition.competition_slug;
      const editionSlug = updatedEditionData.edition.slug;
      toast.success("Utgaveinnstillinger oppdatert.", {
        action:
          competitionSlug && editionSlug
            ? {
                label: "Se offentlig side",
                onClick: () =>
                  router.push(
                    /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
                    `/${competitionSlug}/${editionSlug}` as any,
                  ),
              }
            : undefined,
      });
      onUpdate();
      setIsEditing(false);
    },
    onError: (error) => {
      toast.error(
        `Kunne ikke lagre innstillinger: ${
          error instanceof Error ? error.message : "Ukjent feil"
        }`,
      );
    },
  });

  const handleCancel = () => {
    setLabel(edition.label);
    setSlug(edition.slug);
    setFormat(edition.format);
    setTimezone(edition.timezone);
    setStatus(edition.status);
    setIsEditing(false);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-lg text-foreground">
            Utgaveinnstillinger
          </CardTitle>
          <CardDescription>
            Navn, format, tidssone og status for utgaven.
          </CardDescription>
        </div>
        {!isEditing && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsEditing(true)}
          >
            Rediger
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {isEditing ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="edition-label">Utgavenavn</Label>
              <Input
                id="edition-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edition-slug">Slug</Label>
              <Input
                id="edition-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="f.eks. 2026"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edition-format">Format</Label>
                <select
                  id="edition-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full rounded border border-border px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edition-timezone">Tidssone</Label>
                <select
                  id="edition-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded border border-border px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edition-status">Status</Label>
              <select
                id="edition-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded border border-border px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            {mutation.error && (
              <p className="text-sm text-destructive">
                {mutation.error instanceof Error
                  ? mutation.error.message
                  : "Kunne ikke lagre"}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => mutation.mutate()}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Lagrer..." : "Lagre"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCancel}
                disabled={mutation.isPending}
              >
                Avbryt
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-3 text-sm">
            <div>
              <div className="text-sm font-medium text-muted-foreground">
                Navn
              </div>
              <div className="font-semibold text-foreground">
                {edition.label}
              </div>
            </div>
            <div>
              <div className="text-sm font-medium text-muted-foreground">
                Slug
              </div>
              <div className="font-mono text-foreground">{edition.slug}</div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Format
                </div>
                <div className="font-semibold text-foreground">
                  {FORMATS.find((f) => f.value === edition.format)?.label ??
                    edition.format}
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Tidssone
                </div>
                <div className="font-semibold text-foreground">
                  {edition.timezone}
                </div>
              </div>
            </div>
            <div>
              <div className="text-sm font-medium text-muted-foreground">
                Status
              </div>
              <Badge
                variant={edition.status === "published" ? "accent" : "outline"}
              >
                {translateEditionStatus(edition.status)}
              </Badge>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RegistrationSettingsCard({
  edition,
  editionId,
  onUpdate,
}: {
  edition: EditionData["edition"];
  editionId: string;
  onUpdate: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [startsAt, setStartsAt] = useState(
    toLocalDatetimeString(edition.starts_at),
  );
  const [opensAt, setOpensAt] = useState(
    toLocalDatetimeString(edition.registration_window.opens_at),
  );
  const [closesAt, setClosesAt] = useState(
    toLocalDatetimeString(edition.registration_window.closes_at),
  );
  const [contactEmail, setContactEmail] = useState(edition.contact_email ?? "");
  const [contactPhone, setContactPhone] = useState(edition.contact_phone ?? "");

  // Sync state when edition prop changes (e.g., after refetch)
  useEffect(() => {
    if (!isEditing) {
      setStartsAt(toLocalDatetimeString(edition.starts_at));
      setOpensAt(toLocalDatetimeString(edition.registration_window.opens_at));
      setClosesAt(toLocalDatetimeString(edition.registration_window.closes_at));
      setContactEmail(edition.contact_email ?? "");
      setContactPhone(edition.contact_phone ?? "");
    }
  }, [edition, isEditing]);

  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.PATCH(
        "/api/editions/{edition_id}",
        {
          params: { path: { edition_id: editionId } },
          body: {
            starts_at: startsAt ? new Date(startsAt).toISOString() : null,
            registration_window: {
              opens_at: opensAt ? new Date(opensAt).toISOString() : undefined,
              closes_at: closesAt
                ? new Date(closesAt).toISOString()
                : undefined,
            },
            contact_email: contactEmail || undefined,
            contact_phone: contactPhone || undefined,
          },
          credentials: "include",
        },
      );
      return unwrapResponse({ data, error, response });
    },
    onSuccess: () => {
      toast.success("Påmeldingsinnstillinger oppdatert.");
      onUpdate();
      setIsEditing(false);
    },
    onError: (error) => {
      toast.error(
        `Kunne ikke lagre innstillinger: ${
          error instanceof Error ? error.message : "Ukjent feil"
        }`,
      );
    },
  });

  const handleCancel = () => {
    setStartsAt(toLocalDatetimeString(edition.starts_at));
    setOpensAt(toLocalDatetimeString(edition.registration_window.opens_at));
    setClosesAt(toLocalDatetimeString(edition.registration_window.closes_at));
    setContactEmail(edition.contact_email ?? "");
    setContactPhone(edition.contact_phone ?? "");
    setIsEditing(false);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "Ikke satt";
    return new Date(dateStr).toLocaleString("nb-NO", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-lg text-foreground">
            Påmeldingsinnstillinger
          </CardTitle>
          <CardDescription>
            Turneringsstart, påmeldingsperiode og kontaktinformasjon.
          </CardDescription>
        </div>
        {!isEditing && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsEditing(true)}
          >
            Rediger
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {isEditing ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="tournament-starts-at">
                Turneringsstart (dato og klokkeslett)
              </Label>
              <Input
                id="tournament-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="reg-opens">Påmelding åpner</Label>
                <Input
                  id="reg-opens"
                  type="datetime-local"
                  value={opensAt}
                  onChange={(e) => setOpensAt(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-closes">Påmelding stenger</Label>
                <Input
                  id="reg-closes"
                  type="datetime-local"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contact-email">Kontakt e-post</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="kontakt@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact-phone">Kontakt telefon</Label>
                <Input
                  id="contact-phone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+47 123 45 678"
                />
              </div>
            </div>
            {mutation.error && (
              <p className="text-sm text-destructive">
                {mutation.error instanceof Error
                  ? mutation.error.message
                  : "Kunne ikke lagre"}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => mutation.mutate()}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Lagrer..." : "Lagre"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCancel}
                disabled={mutation.isPending}
              >
                Avbryt
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-3 text-sm">
            <div>
              <div className="text-sm font-medium text-muted-foreground">
                Turneringsstart
              </div>
              <div className="font-semibold text-foreground">
                {formatDate(edition.starts_at)}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Påmelding åpner
                </div>
                <div className="font-semibold text-foreground">
                  {formatDate(edition.registration_window.opens_at)}
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Påmelding stenger
                </div>
                <div className="font-semibold text-foreground">
                  {formatDate(edition.registration_window.closes_at)}
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Kontakt e-post
                </div>
                <div className="font-semibold text-foreground">
                  {edition.contact_email ?? "Ikke satt"}
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Kontakt telefon
                </div>
                <div className="font-semibold text-foreground">
                  {edition.contact_phone ?? "Ikke satt"}
                </div>
              </div>
            </div>
            {edition.entries_locked_at && (
              <div>
                <div className="text-sm font-medium text-muted-foreground">
                  Påmelding låst
                </div>
                <Badge variant="outline">
                  {formatDate(edition.entries_locked_at)}
                </Badge>
              </div>
            )}
            {edition.competition_slug && (
              <PublicRegistrationLinkBox
                competitionSlug={edition.competition_slug}
                editionSlug={edition.slug}
                isPublished={edition.status === "published"}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PublicRegistrationLinkBox({
  competitionSlug,
  editionSlug,
  isPublished,
}: {
  competitionSlug: string;
  editionSlug: string;
  isPublished: boolean;
}) {
  const relativePath = `/competitions/${competitionSlug}/${editionSlug}/register`;
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const fullUrl = origin ? `${origin}${relativePath}` : relativePath;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success("Påmeldingslenke kopiert til utklippstavlen.");
    } catch {
      toast.error("Kunne ikke kopiere lenken.");
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-border/60 bg-background/60 p-3">
      <div className="text-sm font-medium text-muted-foreground">
        Offentlig påmeldingslenke
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs text-foreground">
          {fullUrl}
        </code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void handleCopy()}
        >
          Kopier lenke
        </Button>
        <Button type="button" size="sm" variant="ghost" asChild>
          <a href={relativePath} target="_blank" rel="noopener noreferrer">
            Åpne
          </a>
        </Button>
      </div>
      {!isPublished && (
        <p className="text-xs text-muted-foreground">
          Utgaven må være publisert for at deltakere skal kunne åpne lenken.
        </p>
      )}
    </div>
  );
}

function RulesetNotesCard({
  edition,
  editionId,
  onUpdate,
}: {
  edition: EditionData["edition"];
  editionId: string;
  onUpdate: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [rulesetNotes, setRulesetNotes] = useState(edition.ruleset_notes ?? "");

  useEffect(() => {
    if (!isEditing) {
      setRulesetNotes(edition.ruleset_notes ?? "");
    }
  }, [edition.ruleset_notes, isEditing]);

  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await apiClient.PATCH(
        "/api/editions/{edition_id}",
        {
          params: { path: { edition_id: editionId } },
          body: {
            ruleset_notes: rulesetNotes.trim() || null,
          },
          credentials: "include",
        },
      );
      return unwrapResponse({ data, error, response });
    },
    onSuccess: () => {
      toast.success("Reglementet er oppdatert.");
      onUpdate();
      setIsEditing(false);
    },
    onError: (error) => {
      toast.error(
        `Kunne ikke lagre reglement: ${
          error instanceof Error ? error.message : "Ukjent feil"
        }`,
      );
    },
  });

  const handleCancel = () => {
    setRulesetNotes(edition.ruleset_notes ?? "");
    setIsEditing(false);
  };

  const rulesPath = edition.competition_slug
    ? `/competitions/${edition.competition_slug}/${edition.slug}/rules`
    : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-lg text-foreground">
            Reglement og kampregler (Markdown)
          </CardTitle>
          <CardDescription>
            Publiseres på den offentlige reglementsiden og lenkes fra påmelding
            og scoreboard.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rulesPath ? (
            <Button size="sm" variant="ghost" asChild>
              <a href={rulesPath} target="_blank" rel="noopener noreferrer">
                Åpne reglement
              </a>
            </Button>
          ) : null}
          {!isEditing ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsEditing(true)}
            >
              Rediger
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isEditing ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="edition-ruleset-notes">
                Kampregler (Markdown)
              </Label>
              <textarea
                id="edition-ruleset-notes"
                rows={12}
                maxLength={50000}
                value={rulesetNotes}
                onChange={(event) => setRulesetNotes(event.target.value)}
                placeholder="Skriv turneringsreglement i Markdown (overskrifter, punkter, nummererte lister)..."
                disabled={mutation.isPending}
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            {mutation.error ? (
              <p className="text-sm text-destructive">
                {mutation.error instanceof Error
                  ? mutation.error.message
                  : "Kunne ikke lagre reglement"}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => mutation.mutate()}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Lagrer..." : "Lagre reglement"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCancel}
                disabled={mutation.isPending}
              >
                Avbryt
              </Button>
            </div>
          </>
        ) : edition.ruleset_notes && edition.ruleset_notes.trim().length > 0 ? (
          <div className="prose prose-sm prose-slate max-h-96 max-w-none overflow-y-auto rounded-lg border border-border/50 bg-background/50 p-4 dark:prose-invert">
            <Markdown>{edition.ruleset_notes}</Markdown>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            Ingen kampregler er lagt inn for denne utgaven ennå.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function RegistrationLockCard({
  editionId,
  entriesLockedAt,
}: {
  editionId: string;
  entriesLockedAt: string | null;
}) {
  const queryClient = useQueryClient();

  const lockMutation = useMutation({
    mutationFn: (lock: boolean) =>
      updateEditionScoreboard(editionId, {
        entries_locked: lock,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(editionQueryKey(editionId), data);
      toast.success(
        data.edition.entries_locked_at
          ? "Påmeldinger er låst for denne utgaven."
          : "Påmeldinger er åpnet igjen.",
      );
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Kunne ikke oppdatere påmeldingslåsen.",
      );
    },
  });

  const entriesLockedAtDate = entriesLockedAt
    ? new Date(entriesLockedAt)
    : null;
  const isLockingEntries = lockMutation.isPending;

  async function handleEntryLockChange(lock: boolean) {
    try {
      await lockMutation.mutateAsync(lock);
    } catch (_error) {
      // Handled by mutation onError
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg text-foreground">Påmeldingslås</CardTitle>
        <CardDescription>
          Lås nye påmeldinger når kampoppsettet er i ferd med å publiseres for å
          unngå endringer i laglisten.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          <p className="text-sm text-foreground">
            Status:{" "}
            <span className="font-medium tabular-nums">
              {entriesLockedAtDate
                ? `Låst ${entriesLockedAtDate.toLocaleString("nb-NO", { timeZone: "Europe/Oslo" })}`
                : "Åpen"}
            </span>
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleEntryLockChange(false)}
              disabled={!entriesLockedAtDate || isLockingEntries}
            >
              Åpne påmeldinger
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => handleEntryLockChange(true)}
              disabled={Boolean(entriesLockedAtDate) || isLockingEntries}
            >
              Lås påmeldinger
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RegistrationRequestsCard({ editionId }: { editionId: string }) {
  const queryClient = useQueryClient();

  const [decisionReasons, setDecisionReasons] = useState<
    Record<string, string>
  >({});
  const [reviewingEntryId, setReviewingEntryId] = useState<string | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<{
    id: string;
    teamName: string;
  } | null>(null);

  const entriesQuery = useQuery({
    queryKey: editionEntriesQueryKey(editionId),
    queryFn: ({ signal }) => fetchEditionEntries(editionId, { signal }),
    staleTime: 30_000,
  });

  const entryReviewMutation = useMutation({
    mutationFn: (payload: {
      entryId: string;
      status: "approved" | "rejected";
      reason?: string;
    }) =>
      updateEntryStatus(payload.entryId, {
        status: payload.status,
        ...(payload.reason ? { reason: payload.reason } : {}),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        editionEntriesQueryKey(editionId),
        (current: EntryReview[] | undefined) =>
          current?.map((item) =>
            item.entry.id === updated.id
              ? { ...item, entry: { ...item.entry, ...updated } }
              : item,
          ),
      );
      toast.success("Påmeldingen er oppdatert.");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Kunne ikke oppdatere påmeldingen.",
      );
    },
  });

  const deleteEntryMutation = useMutation({
    mutationFn: (entryId: string) => deleteEntry(entryId),
    onSuccess: (_, entryId) => {
      queryClient.setQueryData(
        editionEntriesQueryKey(editionId),
        (current: EntryReview[] | undefined) =>
          current?.filter((item) => item.entry.id !== entryId),
      );
      toast.success("Påmeldingen er slettet.");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Kunne ikke slette påmeldingen.",
      );
    },
  });

  const entries = entriesQuery.data ?? [];
  const entriesLoading = entriesQuery.isLoading;
  const entriesError =
    entriesQuery.error instanceof Error ? entriesQuery.error.message : null;

  async function handleEntryDecision(
    entryId: string,
    status: "approved" | "rejected",
  ) {
    setReviewingEntryId(entryId);

    try {
      const reason = decisionReasons[entryId]?.trim();
      await entryReviewMutation.mutateAsync({
        entryId,
        status,
        reason: reason ? reason : undefined,
      });
      setDecisionReasons((prev) => ({
        ...prev,
        [entryId]: "",
      }));
    } catch (_error) {
      // Handled by mutation onError
    } finally {
      setReviewingEntryId(null);
    }
  }

  async function handleEntryDelete(entryId: string) {
    try {
      await deleteEntryMutation.mutateAsync(entryId);
    } catch (_error) {
      // Handled by mutation onError
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg text-foreground">
          Påmeldingsforespørsler
        </CardTitle>
        <CardDescription>
          Godkjenn eller avvis nye påmeldinger før kampoppsettet publiseres.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {entriesLoading ? (
          <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
            Laster påmeldinger …
          </div>
        ) : entriesError ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {entriesError}
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-sm text-muted-foreground">
            Ingen påmeldinger tilgjengelig ennå.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {entries.map((item) => {
              const entry = item.entry;
              const isPending = entry.status === "pending";
              const isReviewing = reviewingEntryId === entry.id;
              const squadCount = item.squad_count ?? 0;
              const managerNames = Array.from(
                new Set(
                  [
                    item.team.contact_name,
                    ...(item.team.managers?.map((manager) => manager.name) ??
                      []),
                  ]
                    .map((value) => value?.trim())
                    .filter((value): value is string => Boolean(value)),
                ),
              );
              return (
                <article key={entry.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="text-base font-semibold text-foreground">
                        {item.team.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.team.slug}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={squadCount === 0 ? "warning" : "outline"}
                        className="tabular-nums"
                      >
                        {squadCount} {squadCount === 1 ? "spiller" : "spillere"}
                      </Badge>
                      <Badge
                        variant={
                          entry.status === "approved"
                            ? "success"
                            : entry.status === "pending"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {entryStatusLabel(entry.status)}
                      </Badge>
                    </div>
                  </div>

                  {managerNames.length > 0 ||
                  item.team.contact_email ||
                  item.team.contact_phone ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-foreground">
                      {managerNames.length > 0 ? (
                        <span className="inline-flex items-center gap-1.5">
                          <User
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span>
                            <span className="text-muted-foreground">
                              Lagleder:{" "}
                            </span>
                            {managerNames.join(", ")}
                          </span>
                        </span>
                      ) : null}
                      {item.team.contact_email ? (
                        <a
                          href={`mailto:${item.team.contact_email}`}
                          className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                        >
                          <Mail
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{item.team.contact_email}</span>
                        </a>
                      ) : null}
                      {item.team.contact_phone ? (
                        <a
                          href={`tel:${item.team.contact_phone}`}
                          className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline tabular-nums"
                        >
                          <Phone
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{item.team.contact_phone}</span>
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-2.5 grid gap-2 text-xs text-muted-foreground md:grid-cols-2 tabular-nums">
                    <div>
                      Påmeldt:{" "}
                      {entry.submitted_at
                        ? new Date(entry.submitted_at).toLocaleString("nb-NO", {
                            timeZone: "Europe/Oslo",
                          })
                        : "—"}
                    </div>
                    <div>
                      Notat: {entry.notes ? entry.notes : "Ingen notat"}
                    </div>
                  </div>

                  {isPending ? (
                    <div className="mt-4 space-y-2">
                      <label
                        htmlFor={`decision-${entry.id}`}
                        className="text-sm font-medium text-foreground"
                      >
                        Begrunnelse (valgfritt)
                      </label>
                      <textarea
                        id={`decision-${entry.id}`}
                        value={decisionReasons[entry.id] ?? ""}
                        onChange={(event) =>
                          setDecisionReasons((prev) => ({
                            ...prev,
                            [entry.id]: event.target.value,
                          }))
                        }
                        rows={2}
                        className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  ) : entry.decision_reason ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      Begrunnelse: {entry.decision_reason}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => handleEntryDecision(entry.id, "approved")}
                      disabled={!isPending || isReviewing}
                      className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isReviewing ? "Oppdaterer ..." : "Godkjenn"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEntryDecision(entry.id, "rejected")}
                      disabled={!isPending || isReviewing}
                      className="rounded-md border border-destructive/30 px-4 py-2 text-sm font-semibold text-destructive shadow-sm transition hover:border-destructive/60 hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Avvis
                    </button>
                    {(entry.status === "rejected" ||
                      entry.status === "withdrawn") && (
                      <button
                        type="button"
                        onClick={() =>
                          setEntryToDelete({
                            id: entry.id,
                            teamName: item.team.name,
                          })
                        }
                        disabled={deleteEntryMutation.isPending}
                        className="rounded-md border border-border px-4 py-2 text-sm font-semibold text-muted-foreground shadow-sm transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {deleteEntryMutation.isPending
                          ? "Sletter ..."
                          : "Slett permanent"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </CardContent>

      <AlertDialog
        open={entryToDelete !== null}
        onOpenChange={(open) => !open && setEntryToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Slett påmelding permanent?</AlertDialogTitle>
            <AlertDialogDescription>
              Er du sikker på at du vil slette påmeldingen for{" "}
              <span className="font-semibold">{entryToDelete?.teamName}</span>?
              Denne handlingen kan ikke angres.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (entryToDelete) {
                  void handleEntryDelete(entryToDelete.id);
                  setEntryToDelete(null);
                }
              }}
            >
              Slett permanent
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function entryStatusLabel(status: string) {
  if (status === "approved") return "Godkjent";
  if (status === "rejected") return "Avvist";
  if (status === "pending") return "Venter";
  if (status === "withdrawn") return "Trukket";
  return status;
}

function EditionStatusCard({ edition }: { edition: EditionData["edition"] }) {
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("nb-NO", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg text-foreground">Metadata</CardTitle>
        <CardDescription>Teknisk informasjon om utgaven.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <div className="text-sm font-medium text-muted-foreground">
              Slug
            </div>
            <div className="font-mono text-foreground">{edition.slug}</div>
          </div>
          <div>
            <div className="text-sm font-medium text-muted-foreground">
              Opprettet
            </div>
            <div className="text-foreground">
              {formatDate(edition.created_at)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-muted-foreground">
              Sist oppdatert
            </div>
            <div className="text-foreground">
              {formatDate(edition.updated_at)}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
