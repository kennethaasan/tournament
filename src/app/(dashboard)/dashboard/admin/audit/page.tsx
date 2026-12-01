import { type AuditLogEntry, listAuditLogs } from "@/modules/admin/service";
import { auditScopeTypeEnum } from "@/server/db/schema/shared";
import { Button } from "@/ui/components/button";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { PageHero } from "@/ui/components/page-hero";

export const dynamic = "force-dynamic";

type AuditSearchParams = {
  scopeType?: string;
  scopeId?: string;
  limit?: string;
};

const scopeTypeOptions = auditScopeTypeEnum.enumValues;
type ScopeType = (typeof scopeTypeOptions)[number];
const numberFormatter = new Intl.NumberFormat("nb-NO");
const timestampFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "medium",
});

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams?: AuditSearchParams;
}) {
  const scopeType = parseScopeType(searchParams?.scopeType);
  const scopeId = sanitizeInput(searchParams?.scopeId);
  const limit = parseLimit(searchParams?.limit);

  const auditEntries = await listAuditLogs({
    scopeType,
    scopeId: scopeId ?? undefined,
    limit,
  });

  return (
    <div className="space-y-8">
      <PageHero
        eyebrow="Global administrasjon"
        title="Revisjonslogg og endringshistorikk"
        description="Filtrer hendelser på konkurranse, utgave eller andre domenetyper for å se hvem som gjorde endringer og når."
      />

      <section
        aria-label="Filtrer revisjonslogg"
        className="rounded-xl border border-border bg-card p-5"
      >
        <form className="grid items-end gap-4 md:grid-cols-4" method="get">
          <div className="space-y-1.5">
            <Label htmlFor="audit-scope-type">Omfangstype</Label>
            <select
              id="audit-scope-type"
              name="scopeType"
              defaultValue={scopeType ?? ""}
              className="flex min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              <option value="">Alle</option>
              {scopeTypeOptions.map((option) => (
                <option key={option} value={option}>
                  {scopeTypeLabel(option)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="audit-scope-id">Omfang-ID</Label>
            <Input
              id="audit-scope-id"
              type="text"
              name="scopeId"
              defaultValue={scopeId ?? ""}
              placeholder="UUID"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="audit-limit">Antall rader</Label>
            <Input
              id="audit-limit"
              type="number"
              name="limit"
              min={10}
              max={200}
              step={10}
              defaultValue={limit}
              className="tabular-nums"
            />
          </div>

          <div className="md:col-span-4">
            <Button type="submit" size="sm">
              Filtrer logg
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="audit-events-heading"
            className="font-display text-xl font-bold text-foreground"
          >
            Hendelser
          </h2>
          <p className="tabular-nums text-sm text-muted-foreground">
            Viser {numberFormatter.format(auditEntries.length)} hendelser
          </p>
        </div>

        {auditEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
            Ingen hendelser funnet for det valgte filteret.
          </div>
        ) : (
          <section
            aria-labelledby="audit-events-heading"
            className="responsive-table-wrapper"
          >
            <table className="responsive-table responsive-table--stackable text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3">Tidspunkt</th>
                  <th className="px-4 py-3">Aktør</th>
                  <th className="px-4 py-3">Omfang</th>
                  <th className="px-4 py-3">Handling</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="align-top transition-colors hover:bg-muted/30"
                  >
                    <td
                      data-label="Tidspunkt"
                      className="whitespace-nowrap px-4 py-3 font-medium text-foreground"
                    >
                      {timestampFormatter.format(entry.createdAt)}
                    </td>
                    <td data-label="Aktør" className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {entry.actor.name ?? "System"}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {entry.actor.email ?? "Ingen e-post"}
                      </div>
                    </td>
                    <td data-label="Omfang" className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {scopeTypeLabel(entry.scopeType)}
                      </div>
                      <div className="break-all text-sm text-muted-foreground">
                        {entry.scopeId ?? "Ingen omfang-ID"}
                      </div>
                    </td>
                    <td data-label="Handling" className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {actionLabel(entry.action)} ·{" "}
                        {entityLabel(entry.entityType)}
                      </div>
                      <div className="max-w-[200px] truncate text-sm text-muted-foreground">
                        {entry.entityId}
                      </div>
                    </td>
                    <td data-label="Metadata" className="px-4 py-3">
                      <MetadataPreview entry={entry} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </section>
    </div>
  );
}

function parseScopeType(value?: string): ScopeType | undefined {
  if (!value) {
    return undefined;
  }

  return scopeTypeOptions.includes(value as ScopeType)
    ? (value as ScopeType)
    : undefined;
}

function sanitizeInput(value: string | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

function parseLimit(limitParam: string | undefined): number {
  const fallback = 50;
  if (!limitParam) {
    return fallback;
  }

  const parsed = Number.parseInt(limitParam, 10);
  if (Number.isNaN(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, 10), 200);
}

function scopeTypeLabel(scope: string): string {
  switch (scope) {
    case "competition":
      return "Konkurranse";
    case "edition":
      return "Utgave";
    case "team":
      return "Lag";
    case "match":
      return "Kamp";
    case "user":
      return "Bruker";
    default:
      return scope;
  }
}

function actionLabel(action: string): string {
  switch (action) {
    case "created":
      return "Opprettet";
    case "updated":
      return "Oppdatert";
    case "deleted":
      return "Slettet";
    default:
      return action;
  }
}

function entityLabel(entity: string): string {
  switch (entity) {
    case "match":
      return "Kamp";
    case "match_event":
      return "Kamphendelse";
    case "entry":
      return "Påmelding";
    case "notification":
      return "Varsel";
    default:
      return entity;
  }
}

function MetadataPreview({ entry }: { entry: AuditLogEntry }) {
  const content = JSON.stringify(entry.metadata, null, 2);

  return (
    <details className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
      <summary className="cursor-pointer font-medium text-foreground">
        Vis detaljer
      </summary>
      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted-foreground">
        {content}
      </pre>
    </details>
  );
}
