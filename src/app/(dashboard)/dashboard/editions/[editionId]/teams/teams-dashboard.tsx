"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Download,
  Mail,
  Phone,
  Search,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  type EntryReview,
  editionEntriesQueryKey,
  fetchEditionEntries,
} from "@/lib/api/entries-client";
import {
  type CreateTeamInput,
  createTeam,
  fetchTeams,
  registerTeamEntry,
  teamListQueryKey,
} from "@/lib/api/teams-client";
import { isProblemError } from "@/lib/errors/problem";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/ui/components/form";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { EditionHeader } from "../edition-dashboard";
import {
  describePaymentMark,
  EntryPaymentButton,
} from "./entry-payment-button";

type EditionTeamsDashboardProps = {
  editionId: string;
};

type EntryStatus = EntryReview["entry"]["status"];
type PaymentFilter = "all" | "paid" | "unpaid";

const createTeamSchema = z.object({
  name: z.string().min(1, "Lagnavn er påkrevd."),
  slug: z.string().optional(),
  contactName: z.string().optional(),
  contactEmail: z
    .string()
    .email("Ugyldig e-postadresse.")
    .optional()
    .or(z.literal("")),
  contactPhone: z.string().optional(),
});

type CreateTeamFormValues = z.infer<typeof createTeamSchema>;

function collectManagerNames(item: EntryReview): string[] {
  return Array.from(
    new Set(
      [
        item.team.contact_name,
        ...(item.team.managers?.map((manager) => manager.name) ?? []),
      ]
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );
}

function collectUniqueEmails(items: EntryReview[]): string[] {
  const emails: string[] = [];
  for (const item of items) {
    if (item.team.contact_email?.trim()) {
      emails.push(item.team.contact_email.trim());
    }
    for (const manager of item.team.managers ?? []) {
      if (manager.email?.trim()) {
        emails.push(manager.email.trim());
      }
    }
  }
  return Array.from(new Set(emails));
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  let value = raw === null || raw === undefined ? "" : String(raw);
  if (/^[=+\-@\t\r]/.test(value)) {
    value = `'${value}`;
  }
  if (/[",\n\r;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildTeamsCsv(items: EntryReview[]): string {
  const header = [
    "Lagnavn",
    "Status",
    "Lagleder",
    "E-post",
    "Telefon",
    "Antall spillere",
    "Påmeldt",
    "Notat",
  ];
  const rows = items.map((item) => {
    const managerNames = collectManagerNames(item).join(", ");
    const email =
      item.team.contact_email ?? item.team.managers?.[0]?.email ?? "";
    const phone = item.team.contact_phone ?? "";
    const submitted = item.entry.submitted_at
      ? new Date(item.entry.submitted_at).toLocaleString("nb-NO", {
          timeZone: "Europe/Oslo",
        })
      : "";
    return [
      item.team.name,
      statusLabel(item.entry.status),
      managerNames,
      email,
      phone,
      item.squad_count ?? 0,
      submitted,
      item.entry.notes ?? "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });
  return `\uFEFF${[header.map(escapeCsvCell).join(","), ...rows].join("\n")}`;
}

export function EditionTeamsDashboard({
  editionId,
}: EditionTeamsDashboardProps) {
  const queryClient = useQueryClient();
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<EntryStatus | "all">("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [copiedCount, setCopiedCount] = useState<number | null>(null);

  const entriesQuery = useQuery({
    queryKey: editionEntriesQueryKey(editionId),
    queryFn: ({ signal }) => fetchEditionEntries(editionId, { signal }),
  });

  const entries = entriesQuery.data ?? [];
  const filteredEntries = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (statusFilter !== "all" && item.entry.status !== statusFilter) {
        return false;
      }
      if (
        paymentFilter !== "all" &&
        item.payment?.is_paid !== (paymentFilter === "paid")
      ) {
        return false;
      }
      if (!trimmed) return true;
      const managerMatch =
        item.team.managers?.some(
          (manager) =>
            (manager.name ?? "").toLowerCase().includes(trimmed) ||
            manager.email.toLowerCase().includes(trimmed),
        ) ?? false;
      return (
        item.team.name.toLowerCase().includes(trimmed) ||
        item.team.slug.toLowerCase().includes(trimmed) ||
        (item.team.contact_name ?? "").toLowerCase().includes(trimmed) ||
        (item.team.contact_email ?? "").toLowerCase().includes(trimmed) ||
        (item.team.contact_phone ?? "").toLowerCase().includes(trimmed) ||
        managerMatch
      );
    });
  }, [entries, searchQuery, statusFilter, paymentFilter]);
  // The API only includes the payment for administrators.
  const canSeePayment = entries.some((item) => item.payment);
  const loadError =
    entriesQuery.error instanceof Error ? entriesQuery.error.message : null;
  const filteredEmails = useMemo(
    () => collectUniqueEmails(filteredEntries),
    [filteredEntries],
  );

  async function handleCopyEmails() {
    if (filteredEmails.length === 0) return;
    try {
      await navigator.clipboard.writeText(filteredEmails.join(", "));
      setCopiedCount(filteredEmails.length);
      toast.success(
        `Kopierte ${filteredEmails.length} ${filteredEmails.length === 1 ? "e-postadresse" : "e-postadresser"}.`,
      );
      window.setTimeout(() => setCopiedCount(null), 2500);
    } catch {
      toast.error("Kunne ikke kopiere e-postadresser til utklippstavlen.");
    }
  }

  function handleExportCsv() {
    if (filteredEntries.length === 0) return;
    const csv = buildTeamsCsv(filteredEntries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lagliste-${editionId.slice(0, 8)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <EditionHeader
        editionId={editionId}
        pageTitle="Lagoversikt"
        pageDescription="Her finner du lagene som er påmeldt denne utgaven. Bruk «Stall» eller «Tropp» for rask innlegging av spillere."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {entries.length > 0 ? (
            <>
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Søk lag eller lagleder..."
                  aria-label="Søk i lag eller lagleder"
                  className="min-h-10 w-full rounded-lg border border-input bg-card pl-9 pr-8 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Tøm søk"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { value: "all", label: "Alle" },
                    { value: "approved", label: "Godkjent" },
                    { value: "pending", label: "Venter" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setStatusFilter(option.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === option.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {canSeePayment ? (
                <select
                  value={paymentFilter}
                  onChange={(e) =>
                    setPaymentFilter(e.target.value as PaymentFilter)
                  }
                  aria-label="Filtrer på betaling"
                  className="min-h-9 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground"
                >
                  <option value="all">Betaling: alle</option>
                  <option value="paid">Betalt</option>
                  <option value="unpaid">Ikke betalt</option>
                </select>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filteredEntries.length > 0 ? (
            <>
              {filteredEmails.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyEmails()}
                >
                  {copiedCount !== null ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Kopiert ({copiedCount})</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Kopier e-poster</span>
                    </>
                  )}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Eksporter CSV</span>
              </Button>
            </>
          ) : null}
          <Button onClick={() => setShowAddTeam(!showAddTeam)}>
            {showAddTeam ? "Avbryt" : "Registrer lag"}
          </Button>
        </div>
      </div>

      {showAddTeam && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-300">
          <AddTeamSection
            editionId={editionId}
            existingTeamIds={new Set(entries.map((e) => e.team.id))}
            onSuccess={() => {
              queryClient.invalidateQueries({
                queryKey: editionEntriesQueryKey(editionId),
              });
              setShowAddTeam(false);
            }}
          />
        </div>
      )}

      {entriesQuery.isLoading ? (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Laster lag …
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          Ingen lag er registrert for denne utgaven ennå.
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Ingen lag matcher søket eller filteret.
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {filteredEntries.map((item) => {
            const entry = item.entry;
            const squadCount = item.squad_count ?? 0;
            const managerNames = collectManagerNames(item);
            const paymentMark = item.payment
              ? describePaymentMark(item.payment)
              : null;
            const hasContact =
              managerNames.length > 0 ||
              Boolean(item.team.contact_email) ||
              Boolean(item.team.contact_phone);
            return (
              <article
                key={entry.id}
                className="p-5 transition-colors hover:bg-muted/30"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-base font-semibold text-foreground">
                        {item.team.name}
                      </p>
                      <Badge variant={statusVariant(entry.status)}>
                        {statusLabel(entry.status)}
                      </Badge>
                      <Badge
                        variant={squadCount === 0 ? "warning" : "outline"}
                        className="tabular-nums"
                      >
                        {squadCount} {squadCount === 1 ? "spiller" : "spillere"}
                      </Badge>
                      {item.payment ? (
                        <Badge
                          variant={item.payment.is_paid ? "success" : "warning"}
                        >
                          {item.payment.is_paid ? "Betalt" : "Ikke betalt"}
                        </Badge>
                      ) : null}
                    </div>
                    {hasContact ? (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground">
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
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Ingen kontaktinfo registrert
                      </p>
                    )}
                    {entry.notes ? (
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Notat:{" "}
                        </span>
                        {entry.notes}
                      </p>
                    ) : null}
                    <p className="tabular-nums text-xs text-muted-foreground">
                      {item.team.slug} · Påmelding:{" "}
                      {entry.submitted_at
                        ? new Date(entry.submitted_at).toLocaleString("nb-NO", {
                            timeZone: "Europe/Oslo",
                          })
                        : "Ikke registrert"}
                    </p>
                    {paymentMark ? (
                      <p className="tabular-nums text-xs text-muted-foreground">
                        {paymentMark}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.payment ? (
                      <EntryPaymentButton
                        editionId={editionId}
                        entryId={entry.id}
                        teamName={item.team.name}
                        payment={item.payment}
                      />
                    ) : null}
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/dashboard/teams/${item.team.id}/roster`}>
                        Stall
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={
                          /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
                          `/dashboard/editions/${editionId}/teams/${item.team.id}/squad` as any
                        }
                      >
                        Tropp
                      </Link>
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function statusLabel(status: EntryStatus) {
  switch (status) {
    case "pending":
      return "Venter";
    case "approved":
      return "Godkjent";
    case "rejected":
      return "Avvist";
    case "withdrawn":
      return "Trukket";
    default:
      return status;
  }
}

function statusVariant(status: EntryStatus) {
  switch (status) {
    case "approved":
      return "accent";
    case "pending":
      return "outline";
    case "rejected":
    case "withdrawn":
      return "default";
    default:
      return "outline";
  }
}

function AddTeamSection({
  editionId,
  existingTeamIds,
  onSuccess,
}: {
  editionId: string;
  existingTeamIds: Set<string>;
  onSuccess: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"search" | "create">("search");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex gap-4 text-base">
          <button
            type="button"
            onClick={() => setActiveTab("search")}
            className={`border-b-2 pb-1 text-sm font-medium transition-colors ${
              activeTab === "search"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Søk etter lag
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("create")}
            className={`border-b-2 pb-1 text-sm font-medium transition-colors ${
              activeTab === "create"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Opprett nytt lag
          </button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {activeTab === "search" ? (
          <SearchTeamForm
            editionId={editionId}
            existingTeamIds={existingTeamIds}
            onSuccess={onSuccess}
          />
        ) : (
          <CreateTeamForm editionId={editionId} onSuccess={onSuccess} />
        )}
      </CardContent>
    </Card>
  );
}

function SearchTeamForm({
  editionId,
  existingTeamIds,
  onSuccess,
}: {
  editionId: string;
  existingTeamIds: Set<string>;
  onSuccess: () => void;
}) {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  // Fetch all teams to filter client-side
  const { data: teams, isLoading } = useQuery({
    queryKey: teamListQueryKey(),
    queryFn: ({ signal }) => fetchTeams({ signal }),
  });

  const registerMutation = useMutation({
    mutationFn: async (teamId: string) => {
      await registerTeamEntry(teamId, { edition_id: editionId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamListQueryKey() });
      onSuccess();
    },
  });

  const filteredTeams =
    teams?.filter((team) => {
      if (existingTeamIds.has(team.id)) return false;
      if (!search) return false;
      return (
        team.name.toLowerCase().includes(search.toLowerCase()) ||
        team.slug.toLowerCase().includes(search.toLowerCase())
      );
    }) ?? [];

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="team-search">Søk etter lagnavn</Label>
        <Input
          id="team-search"
          placeholder="F.eks. 'Start' eller 'Viking'"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="max-h-60 overflow-y-auto rounded-md border border-border bg-card p-2">
        {isLoading ? (
          <p className="p-2 text-sm text-muted-foreground">Laster lag...</p>
        ) : !search ? (
          <p className="p-2 text-sm text-muted-foreground">
            Skriv inn navn for å søke
          </p>
        ) : filteredTeams.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">Ingen lag funnet</p>
        ) : (
          <div className="space-y-1">
            {filteredTeams.map((team) => (
              <div
                key={team.id}
                className="flex items-center justify-between rounded p-2 hover:bg-muted"
              >
                <div>
                  <p className="font-medium">{team.name}</p>
                  <p className="text-xs text-muted-foreground">{team.slug}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => registerMutation.mutate(team.id)}
                  disabled={registerMutation.isPending}
                >
                  {registerMutation.isPending ? "Legger til..." : "Legg til"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
      {registerMutation.error && (
        <p className="text-sm text-destructive">
          {registerMutation.error instanceof Error
            ? registerMutation.error.message
            : "Kunne ikke legge til lag"}
        </p>
      )}
    </div>
  );
}

function CreateTeamForm({
  editionId,
  onSuccess,
}: {
  editionId: string;
  onSuccess: () => void;
}) {
  const queryClient = useQueryClient();

  const form = useForm<CreateTeamFormValues>({
    resolver: zodResolver(createTeamSchema),
    defaultValues: {
      name: "",
      slug: "",
      contactName: "",
      contactEmail: "",
      contactPhone: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: CreateTeamInput) => {
      // 1. Create team
      let newTeam: Awaited<ReturnType<typeof createTeam>>;
      try {
        newTeam = await createTeam({
          name: data.name,
          slug: data.slug || null,
          editionId,
          contactName: data.contactName || null,
          contactEmail: data.contactEmail || null,
          contactPhone: data.contactPhone || null,
        });
      } catch (error) {
        if (isProblemError(error) && error.problem.status === 409) {
          const conflictingSlug = error.problem.meta?.slug;
          if (typeof conflictingSlug !== "string") {
            throw error;
          }

          const teams = await fetchTeams({ slug: conflictingSlug });
          const existingTeam = teams.find(
            (team) => team.slug === conflictingSlug,
          );

          if (existingTeam) {
            await registerTeamEntry(existingTeam.id, { edition_id: editionId });
            return existingTeam;
          }
        }

        throw error;
      }

      // 2. Register to edition
      await registerTeamEntry(newTeam.id, { edition_id: editionId });
      return newTeam;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamListQueryKey() });
      onSuccess();
    },
  });

  const onSubmit = (data: CreateTeamFormValues) => {
    createMutation.mutate(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Lagnavn *</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="slug"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Slug (valgfritt)</FormLabel>
                <FormControl>
                  <Input placeholder="f.eks. lag-navn-g14" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="contactName"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>Lagleder / kontaktperson (valgfritt)</FormLabel>
                <FormControl>
                  <Input placeholder="Fullt navn" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="contactEmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kontakt e-post (valgfritt)</FormLabel>
                <FormControl>
                  <Input type="email" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="contactPhone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kontakt tlf (valgfritt)</FormLabel>
                <FormControl>
                  <Input type="tel" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {createMutation.error && (
          <div className="text-sm text-destructive">
            {createMutation.error instanceof Error
              ? createMutation.error.message
              : "Kunne ikke opprette lag"}
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Oppretter..." : "Opprett og legg til"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
