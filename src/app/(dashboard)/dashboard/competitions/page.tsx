import type { Route } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { translateEditionFormat } from "@/lib/utils/translations";
import { getCompetitionsForUser } from "@/modules/admin/service";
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
import { PageHero } from "@/ui/components/page-hero";

export const dynamic = "force-dynamic";

const datetimeFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export default async function MyCompetitionsPage() {
  const session = await getSessionFromHeaders(await headers());

  if (!session?.user?.id) {
    redirect("/auth/login");
  }

  const isGlobalAdmin = userHasRole(session, "global_admin");

  if (isGlobalAdmin) {
    redirect("/dashboard/admin/overview");
  }

  const competitions = await getCompetitionsForUser(session.user.id);

  return (
    <div className="space-y-8">
      <PageHero
        eyebrow="Dashboard"
        title="Dine konkurranser"
        description="Administrer konkurranser og utgaver du har tilgang til som konkurranseadministrator."
      />

      {competitions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <p className="text-base font-medium text-foreground">
            Du har ikke tilgang til noen konkurranser enda.
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Kontakt en global administrator for å bli lagt til som
            konkurranseadministrator.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {competitions.map((competition) => {
            const sortedEditions = [...competition.editions].sort((a, b) =>
              b.slug.localeCompare(a.slug, "nb", { numeric: true }),
            );
            const publishedEditions = sortedEditions.filter(
              (edition) => edition.status === "published",
            ).length;
            const draftEditions = sortedEditions.filter(
              (edition) => edition.status === "draft",
            ).length;

            return (
              <Card key={competition.id}>
                <CardHeader className="border-b border-border">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <CardTitle className="font-display text-xl">
                        <Link
                          href={`/dashboard/competitions/${competition.id}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {competition.name}
                        </Link>
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {competition.description ??
                          `${competition.slug} · ${competition.defaultTimezone}`}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <Badge variant="success">
                        {publishedEditions} publisert
                      </Badge>
                      <Badge variant="outline">{draftEditions} utkast</Badge>
                      {competition.archivedAt ? (
                        <Badge variant="outline">Arkivert</Badge>
                      ) : (
                        <Badge variant="accent">Aktiv</Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  {sortedEditions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Ingen utgaver opprettet enda.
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
                              {edition.slug} ·{" "}
                              {translateEditionFormat(edition.format)} ·{" "}
                              {edition.timezone}
                            </div>
                            <div className="tabular-nums text-sm text-muted-foreground">
                              Sist oppdatert {formatDate(edition.updatedAt)}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button asChild size="sm" variant="default">
                              <Link
                                href={
                                  `/dashboard/editions/${edition.id}` as Route
                                }
                              >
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
                  <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/dashboard/competitions/${competition.id}`}>
                        Konkurransedetaljer
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        href={
                          `/dashboard/competitions/${competition.id}/venues` as Route
                        }
                      >
                        Arenaer
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatDate(date: Date | null): string {
  if (!date) {
    return "Ingen registrert";
  }

  return datetimeFormatter.format(date);
}
