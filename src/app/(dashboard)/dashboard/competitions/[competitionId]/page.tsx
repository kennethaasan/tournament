import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { extractMarkdownSummary } from "@/lib/utils/markdown";
import {
  translateEditionFormat,
  translateRole,
} from "@/lib/utils/translations";
import { getCompetitionDetail } from "@/modules/admin/service";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";
import { PageHero } from "@/ui/components/page-hero";
import { CompetitionArchiveControls } from "./competition-archive-controls";
import { CompetitionDescriptionCard } from "./competition-description-card";

type PageProps = {
  params: Promise<{
    competitionId?: string;
  }>;
  searchParams?: {
    welcome?: string;
  };
};

export const dynamic = "force-dynamic";

const datetimeFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export default async function CompetitionDetailPage({
  params,
  searchParams,
}: PageProps) {
  const resolvedParams = await params;
  const competitionId = resolvedParams.competitionId;
  if (!competitionId) {
    notFound();
  }

  const competition = await getCompetitionDetail(competitionId);
  const shouldShowWelcome = searchParams?.welcome === "1";
  const sortedEditions = [...competition.editions].sort((a, b) => {
    const bySlug = b.slug.localeCompare(a.slug, "nb", { numeric: true });
    if (bySlug !== 0) return bySlug;
    return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
  });
  const publishedEditions = sortedEditions.filter(
    (edition) => edition.status === "published",
  ).length;
  const draftEditions = sortedEditions.filter(
    (edition) => edition.status === "draft",
  ).length;

  return (
    <div className="space-y-8">
      <PageHero
        eyebrow="Konkurranse"
        title={competition.name}
        description={
          extractMarkdownSummary(competition.description, 220) ??
          "Administrer utgaver, arenaer og rettigheter for konkurransen."
        }
        actionLabel="Ny utgave"
        actionHref={
          `/dashboard/competitions/${competition.id}/editions/new` as Route
        }
        secondaryAction={
          <div className="flex flex-wrap gap-2">
            <Button asChild size="default" variant="outline">
              <Link
                href={
                  `/dashboard/competitions/${competition.id}/venues` as Route
                }
              >
                Arenaer
              </Link>
            </Button>
            <Button asChild size="default" variant="outline">
              <Link href={`/competitions/${competition.slug}` as Route}>
                Offentlig side
              </Link>
            </Button>
          </div>
        }
      />
      {shouldShowWelcome ? (
        <Card className="border-primary/30 bg-accent/40">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-lg">
              Neste steg: få konkurransen klar
            </CardTitle>
            <CardDescription>
              Du er nå administrator. Bruk sjekklisten for å komme raskt i mål.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-0">
            {[
              {
                href: "/dashboard/invitations" as Route,
                title: "Inviter samarbeidspartnere",
                desc: "Legg til flere administratorer som kan hjelpe.",
              },
              {
                href: `/dashboard/competitions/${competition.id}/venues` as Route,
                title: "Registrer arenaer",
                desc: "Legg inn baner før kampoppsettet.",
              },
              {
                href: `/dashboard/competitions/${competition.id}/editions/new` as Route,
                title: "Opprett neste utgave",
                desc: "Klar når du vil legge til flere sesonger.",
              },
            ].map((step) => (
              <Link
                key={step.href}
                href={step.href}
                className="group flex items-center justify-between gap-4 py-3 text-sm transition-colors hover:text-primary"
              >
                <div>
                  <div className="font-semibold text-foreground group-hover:text-primary">
                    {step.title}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {step.desc}
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Konkurransedetaljer</CardTitle>
            <CardDescription>
              Slug, tidssone og status for konkurransen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border text-sm">
              <div className="flex justify-between gap-4 py-2.5 first:pt-0">
                <dt className="text-muted-foreground">Slug</dt>
                <dd className="font-semibold text-foreground">
                  {competition.slug}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Tidssone</dt>
                <dd className="font-semibold text-foreground">
                  {competition.defaultTimezone}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Opprettet</dt>
                <dd className="tabular-nums font-semibold text-foreground">
                  {formatDate(competition.createdAt)}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="flex flex-wrap gap-2 tabular-nums">
                  <Badge variant="success">{publishedEditions} publisert</Badge>
                  <Badge variant="outline">{draftEditions} utkast</Badge>
                  {competition.archivedAt ? (
                    <Badge variant="outline">Arkivert</Badge>
                  ) : (
                    <Badge variant="accent">Aktiv</Badge>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Administratorer</CardTitle>
            <CardDescription>
              Roller med tilgang til konkurransen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {competition.administrators.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Ingen administratorer er registrert.
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {competition.administrators.map((administrator) => (
                  <li
                    key={administrator.userId}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-foreground">
                        {administrator.name}
                      </div>
                      <div className="truncate text-sm text-muted-foreground">
                        {administrator.email}
                      </div>
                    </div>
                    <Badge variant="outline">
                      {translateRole(administrator.role)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="font-display text-xl">Utgaver</CardTitle>
          <CardDescription>
            Gå direkte til kampoppsett, scoreboard og detaljer for hver utgave.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {sortedEditions.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Ingen utgaver opprettet enda. Bruk «Ny utgave» for å komme i gang.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {sortedEditions.map((edition) => (
                <li
                  key={edition.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-foreground">
                        {edition.label}
                      </span>
                      {edition.status === "published" ? (
                        <Badge variant="success">Publisert</Badge>
                      ) : (
                        <Badge variant="outline">Utkast</Badge>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {edition.slug} · {translateEditionFormat(edition.format)}{" "}
                      · {edition.timezone}
                    </div>
                    <div className="tabular-nums text-sm text-muted-foreground">
                      Sist oppdatert {formatDate(edition.updatedAt)}
                      {edition.registrationOpensAt
                        ? ` · Påmelding åpner ${formatDate(edition.registrationOpensAt)}`
                        : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="default">
                      <Link href={`/dashboard/editions/${edition.id}` as Route}>
                        Administrer utgave
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={
                          `/competitions/${competition.slug}/${edition.slug}/scoreboard` as Route
                        }
                      >
                        Offentlig scoreboard
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <CompetitionDescriptionCard
        competitionId={competition.id}
        competitionSlug={competition.slug}
        initialDescription={competition.description}
      />

      <CompetitionArchiveControls
        competitionId={competition.id}
        archivedAt={competition.archivedAt?.toISOString() ?? null}
      />
    </div>
  );
}

function formatDate(date: Date | null): string {
  if (!date) {
    return "Ingen registrert";
  }

  return datetimeFormatter.format(date);
}
