import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { translateEntryStatus } from "@/lib/utils/translations";
import {
  getCompetitionsForUser,
  getGlobalAdminOverview,
  getTeamsForUser,
} from "@/modules/admin/service";
import { getSessionFromHeaders, userHasRole } from "@/server/auth";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";
import { buildDashboardSections } from "@/ui/components/navigation-data";
import { PageHero } from "@/ui/components/page-hero";

export default async function DashboardHomePage() {
  const session = await getSessionFromHeaders(await headers());
  const userId = session?.user?.id;

  const roleFlags = {
    isGlobalAdmin: userHasRole(session, "global_admin"),
    isCompetitionAdmin: userHasRole(session, "competition_admin"),
    isTeamManager: userHasRole(session, "team_manager"),
  };
  const hasAnyRole =
    roleFlags.isGlobalAdmin ||
    roleFlags.isCompetitionAdmin ||
    roleFlags.isTeamManager;
  const sections = buildDashboardSections(roleFlags)
    .map((section) => ({
      ...section,
      links: section.links.filter((link) => link.href !== "/dashboard"),
    }))
    .filter((section) => section.links.length > 0);

  const managedTeams =
    roleFlags.isTeamManager && userId ? await getTeamsForUser(userId) : [];
  const managedCompetitions = roleFlags.isGlobalAdmin
    ? (await getGlobalAdminOverview()).competitions.map((comp) => ({
        id: comp.id,
        name: comp.name,
        slug: comp.slug,
      }))
    : roleFlags.isCompetitionAdmin && userId
      ? await getCompetitionsForUser(userId)
      : [];

  const firstTeam = managedTeams[0];
  const primaryAction =
    !hasAnyRole || roleFlags.isGlobalAdmin
      ? { label: "Opprett konkurranse", href: "/dashboard/competitions/new" }
      : roleFlags.isCompetitionAdmin
        ? { label: "Mine konkurranser", href: "/dashboard/competitions" }
        : firstTeam
          ? {
              label: "Administrer stall",
              href: `/dashboard/teams/${firstTeam.id}/roster`,
            }
          : null;

  const roleLabel = roleFlags.isGlobalAdmin
    ? "Global admin"
    : roleFlags.isCompetitionAdmin
      ? "Konkurranseadmin"
      : roleFlags.isTeamManager
        ? "Lagleder"
        : "Bruker";

  const competitionsHeading = roleFlags.isGlobalAdmin
    ? "Konkurranser"
    : "Mine konkurranser";

  return (
    <div className="space-y-10">
      <PageHero
        eyebrow={`Dashboard · ${roleLabel}`}
        title="Oversikt og snarveier"
        description="Samle oppgaver, konkurranser og lagverktøy på ett sted."
        actionLabel={primaryAction?.label}
        actionHref={primaryAction?.href as Route | undefined}
      />

      {!hasAnyRole ? (
        <Card className="border-primary/30 bg-accent/40">
          <CardHeader className="space-y-2">
            <CardTitle className="text-lg text-foreground">
              Velkommen! Opprett din første konkurranse.
            </CardTitle>
            <CardDescription>
              Du trenger ingen invitasjon for å komme i gang. Når du oppretter
              en konkurranse blir du automatisk administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/dashboard/competitions/new">
                Opprett konkurranse
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {managedTeams.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-foreground">
              Mine lag
            </h2>
            <span className="tabular-nums text-sm font-medium text-muted-foreground">
              {managedTeams.length} lag
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {managedTeams.map((team) => (
              <Card key={team.id}>
                <CardHeader className="pb-3">
                  <CardTitle>{team.name}</CardTitle>
                  <CardDescription>{team.slug}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Link
                    href={`/dashboard/teams/${team.id}/roster` as Route}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50"
                  >
                    <span>Gå til stall</span>
                    <ArrowRight
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                  {team.entries.length > 0 && (
                    <div className="space-y-2 border-t border-border pt-3">
                      <p className="text-sm font-medium text-muted-foreground">
                        Aktive påmeldinger
                      </p>
                      <div className="divide-y divide-border">
                        {team.entries.map((entry) => (
                          <Link
                            key={entry.id}
                            href={
                              /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
                              `/dashboard/editions/${entry.editionId}/teams/${team.id}/squad` as any
                            }
                            className="group flex items-center justify-between gap-2 py-2 text-sm transition-colors hover:text-primary"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-foreground group-hover:text-primary">
                                {entry.competitionName}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {entry.editionLabel}
                              </p>
                            </div>
                            <Badge variant="outline">
                              {translateEntryStatus(entry.status)}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {managedCompetitions.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-foreground">
              {competitionsHeading}
            </h2>
            <div className="flex items-center gap-3">
              <span className="tabular-nums text-sm font-medium text-muted-foreground">
                {managedCompetitions.length} totalt
              </span>
              {roleFlags.isGlobalAdmin ? (
                <Link
                  href="/dashboard/admin/overview"
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  Se plattformstatus
                </Link>
              ) : null}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {managedCompetitions.slice(0, 6).map((comp) => (
              <Card key={comp.id}>
                <CardHeader className="pb-3">
                  <CardTitle>{comp.name}</CardTitle>
                  <CardDescription>{comp.slug}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Link
                    href={`/dashboard/competitions/${comp.id}` as Route}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50"
                  >
                    <span>Administrer konkurranse</span>
                    <ArrowRight
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-foreground">
          Snarveier
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          {sections.map((section) => (
            <Card key={section.label}>
              <CardHeader className="border-b border-border pb-4">
                <CardTitle>{section.label}</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border pt-0">
                {section.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href as Route}
                    className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:text-primary"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-foreground group-hover:text-primary">
                        {link.label}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {link.description}
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
