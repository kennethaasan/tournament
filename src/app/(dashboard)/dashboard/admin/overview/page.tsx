import { AlertCircle, Gavel, History, Plus, Users } from "lucide-react";
import Link from "next/link";
import { getGlobalAdminOverview } from "@/modules/admin/service";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { NavigationGrid } from "@/ui/components/navigation-links";
import { PageHero } from "@/ui/components/page-hero";

export const dynamic = "force-dynamic";

const numberFormatter = new Intl.NumberFormat("nb-NO");
const datetimeFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export default async function AdminOverviewPage() {
  const overview = await getGlobalAdminOverview();

  const metricCards = [
    {
      label: "Aktive konkurranser",
      value: overview.metrics.totalCompetitions,
    },
    {
      label: "Publiserte utgaver",
      value: overview.metrics.publishedEditions,
    },
    {
      label: "Utkast til utgaver",
      value: overview.metrics.draftEditions,
    },
    {
      label: "Ventende invitasjoner",
      value: overview.metrics.pendingInvitations,
    },
    {
      label: "Uleste varsler",
      value: overview.metrics.unreadNotifications,
    },
    {
      label: "Administratorer",
      value: overview.metrics.totalAdministrators,
    },
    {
      label: "Åpne tvistesaker",
      value: overview.metrics.unresolvedDisputes,
    },
    {
      label: "Ventende påmeldinger",
      value: overview.metrics.pendingEntries,
    },
  ];

  return (
    <div className="space-y-10">
      <PageHero
        eyebrow="Global administrasjon"
        title="Plattformsstatus og konkurranser"
        description="Overvåk aktiviteten på tvers av alle konkurranser, utgaver, invitasjoner og åpne oppgaver."
        actionLabel="Opprett konkurranse"
        actionHref="/dashboard/competitions/new"
      />

      <section aria-label="Nøkkeltall">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metricCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-border bg-card p-4"
            >
              <p className="text-sm font-medium text-muted-foreground">
                {card.label}
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-foreground">
                {numberFormatter.format(card.value)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between border-b border-border pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              Konkurranser
            </h2>
            <p className="text-sm text-muted-foreground">
              Oversikt over alle turneringer og gjeldende status.
            </p>
          </div>
          <span className="tabular-nums text-sm font-medium text-muted-foreground">
            {overview.competitions.length} totalt
          </span>
        </div>

        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {overview.competitions.map((competition) => {
            const publishedCount = competition.editions.filter(
              (e) => e.status === "published",
            ).length;
            const draftCount = competition.editions.filter(
              (e) => e.status === "draft",
            ).length;

            return (
              <div
                key={competition.id}
                className="flex flex-col gap-5 p-5 transition-colors duration-150 hover:bg-muted/30 lg:flex-row lg:items-center lg:gap-8"
              >
                {/* Main Info */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/dashboard/competitions/${competition.id}`}
                      className="font-display text-lg font-bold text-foreground underline-offset-4 hover:text-primary hover:underline"
                    >
                      {competition.name}
                    </Link>
                    {competition.archivedAt ? (
                      <Badge variant="outline">Arkivert</Badge>
                    ) : (
                      <Badge variant="success">Aktiv</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span>{competition.slug}</span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDate(competition.health.lastAuditEventAt)}
                    </span>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-2 gap-4 tabular-nums sm:grid-cols-3 lg:flex lg:gap-8">
                  <div className="min-w-[110px] space-y-0.5">
                    <p className="text-sm font-medium text-muted-foreground">
                      Utgaver
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {numberFormatter.format(publishedCount)} publisert
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {numberFormatter.format(draftCount)} utkast
                    </p>
                  </div>

                  <div className="min-w-[140px] space-y-0.5">
                    <p className="text-sm font-medium text-muted-foreground">
                      Oppgaver
                    </p>
                    {competition.health.pendingEntries > 0 ? (
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-300">
                        <AlertCircle
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {competition.health.pendingEntries} påmeldinger
                        </span>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Ingen påmeldinger
                      </p>
                    )}
                    {competition.health.unresolvedDisputes > 0 ? (
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
                        <Gavel
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {competition.health.unresolvedDisputes} tvister
                        </span>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Ingen tvister
                      </p>
                    )}
                  </div>

                  <div className="min-w-[120px] space-y-0.5">
                    <p className="text-sm font-medium text-muted-foreground">
                      Administratorer
                    </p>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <Users
                        className="h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>{competition.administrators.length}</span>
                    </div>
                    <p className="max-w-[140px] truncate text-sm text-muted-foreground">
                      {competition.administrators
                        .map((a) => a.name.split(" ")[0])
                        .join(", ")}
                    </p>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-row gap-2 border-t border-border pt-4 lg:flex-col lg:border-t-0 lg:pt-0">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/dashboard/competitions/${competition.id}`}>
                      Administrer
                    </Link>
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <Link
                      href={`/dashboard/competitions/${competition.id}/editions/new`}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Ny utgave</span>
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-8">
        <h2 className="font-display text-xl font-bold text-foreground">
          Hurtiglenker
        </h2>
        <NavigationGrid />
      </section>
    </div>
  );
}

function formatDate(date: Date | null): string {
  if (!date) {
    return "Ingen registrert";
  }

  return datetimeFormatter.format(date);
}
