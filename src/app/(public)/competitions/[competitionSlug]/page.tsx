import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { ProblemError } from "@/lib/errors/problem";
import { extractMarkdownSummary } from "@/lib/utils/markdown";
import {
  getPublicCompetitionOverview,
  type PublicCompetitionEditionSummary,
} from "@/modules/public/competition-service";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";

type PageParams = {
  competitionSlug: string;
};

type PageProps = {
  params: Promise<PageParams>;
};

export const dynamic = "force-dynamic";

const FORMAT_LABELS: Record<PublicCompetitionEditionSummary["format"], string> =
  {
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

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("nb-NO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone,
  }).format(parsed);
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const resolvedParams = await params;

  try {
    const overview = await getPublicCompetitionOverview(
      resolvedParams.competitionSlug,
    );
    const description =
      extractMarkdownSummary(overview.competition.description, 180) ??
      `Oversikt over utgaver, påmelding, reglement og resultater for ${overview.competition.name}.`;

    return {
      title: overview.competition.name,
      description,
      openGraph: {
        title: overview.competition.name,
        description,
        type: "website",
      },
    };
  } catch {
    return {
      title: "Konkurranse",
      description: "Turneringsoversikt, reglement og tidligere utgaver.",
    };
  }
}

export default async function PublicCompetitionPage({ params }: PageProps) {
  const resolvedParams = await params;

  let overview: Awaited<ReturnType<typeof getPublicCompetitionOverview>>;
  try {
    overview = await getPublicCompetitionOverview(
      resolvedParams.competitionSlug,
    );
  } catch (error) {
    if (error instanceof ProblemError && error.problem.status === 404) {
      notFound();
    }
    throw error;
  }

  const { competition, editions } = overview;
  const activeEdition =
    editions.find(
      (edition) =>
        edition.status === "published" &&
        edition.registration_status === "open",
    ) ??
    editions.find((edition) => edition.status === "published") ??
    editions[0] ??
    null;

  return (
    <main className="page-shell">
      <div className="page-padding mx-auto max-w-5xl space-y-10">
        <header className="space-y-4 rounded-3xl border border-border/70 bg-gradient-to-br from-primary/10 via-card/80 to-card/60 p-8 shadow-lg sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent" className="uppercase tracking-[0.2em]">
              Turnering
            </Badge>
            <Badge variant="outline">
              {editions.length} {editions.length === 1 ? "utgave" : "utgaver"}
            </Badge>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            {competition.name}
          </h1>
          {activeEdition ? (
            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span>
                  Aktuell utgave:{" "}
                  <strong className="text-foreground">
                    {activeEdition.label}
                  </strong>
                </span>
                {activeEdition.starts_at ? (
                  <span>
                    Turneringsstart:{" "}
                    <strong className="text-foreground">
                      {formatDateTime(
                        activeEdition.starts_at,
                        activeEdition.timezone,
                      )}
                    </strong>
                  </span>
                ) : null}
                {activeEdition.registration_status === "open" &&
                activeEdition.registration_window.closes_at ? (
                  <span>
                    Påmeldingsfrist:{" "}
                    <strong className="text-foreground">
                      {formatDateTime(
                        activeEdition.registration_window.closes_at,
                        activeEdition.timezone,
                      )}
                    </strong>
                  </span>
                ) : null}
                {activeEdition.contact_email ? (
                  <span>
                    Kontakt:{" "}
                    <a
                      href={`mailto:${activeEdition.contact_email}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {activeEdition.contact_email}
                    </a>
                  </span>
                ) : null}
                {activeEdition.contact_phone ? (
                  <span>
                    Telefon:{" "}
                    <a
                      href={`tel:${activeEdition.contact_phone}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {activeEdition.contact_phone}
                    </a>
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-3">
                {activeEdition.status === "published" &&
                activeEdition.registration_status === "open" ? (
                  <Button asChild size="lg">
                    <Link
                      href={
                        `/competitions/${competition.slug}/${activeEdition.slug}/register` as Route
                      }
                    >
                      Meld på lag
                    </Link>
                  </Button>
                ) : null}
                <Button asChild size="lg" variant="outline">
                  <Link
                    href={
                      `/competitions/${competition.slug}/${activeEdition.slug}/scoreboard` as Route
                    }
                  >
                    Se scoreboard / kampoppsett
                  </Link>
                </Button>
                {activeEdition.has_rules ? (
                  <Button asChild size="lg" variant="secondary">
                    <Link
                      href={
                        `/competitions/${competition.slug}/${activeEdition.slug}/rules` as Route
                      }
                    >
                      Les reglement
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </header>

        {competition.description ? (
          <Card className="border-border/70 bg-card/80">
            <CardHeader>
              <CardTitle className="text-xl text-foreground">
                Om turneringen og historikk
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="prose prose-slate max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-a:text-primary">
                <Markdown
                  components={{
                    img: ({ src, alt }) => {
                      const imageSrc = typeof src === "string" ? src : "";
                      if (!imageSrc) {
                        return null;
                      }
                      return (
                        <a
                          href={imageSrc}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group my-3 block overflow-hidden rounded-xl border border-border/70 bg-muted/30 no-underline transition hover:border-primary/60 hover:shadow-md"
                        >
                          {/* biome-ignore lint/performance/noImgElement: Dynamic Markdown archive images use native img with lazy loading */}
                          <img
                            src={imageSrc}
                            alt={alt ?? ""}
                            loading="lazy"
                            className="m-0 max-h-[28rem] w-full object-contain bg-background/60"
                          />
                          <span className="flex items-center justify-between gap-2 border-t border-border/60 bg-card/80 px-3 py-2 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {alt || "Bilde"}
                            </span>
                            <span className="shrink-0 text-primary group-hover:underline">
                              Åpne i full størrelse ↗
                            </span>
                          </span>
                        </a>
                      );
                    },
                    a: ({ href, children, ...rest }) => {
                      const isExternal =
                        typeof href === "string" && /^https?:\/\//i.test(href);
                      return (
                        <a
                          href={href}
                          {...(isExternal
                            ? { target: "_blank", rel: "noopener noreferrer" }
                            : {})}
                          {...rest}
                        >
                          {children}
                        </a>
                      );
                    },
                  }}
                >
                  {competition.description}
                </Markdown>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-foreground">
              Utgaver og tidligere turneringer
            </h2>
            <p className="text-sm text-muted-foreground">
              Utforsk både årets utgave og tidligere publiserte eller arkiverte
              utgaver av {competition.name}.
            </p>
          </div>

          {editions.length === 0 ? (
            <Card className="border-border/70 bg-card/70">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Ingen publiserte utgaver er tilgjengelige ennå.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {editions.map((edition) => {
                const startsAtLabel = formatDateTime(
                  edition.starts_at,
                  edition.timezone,
                );
                const isOpen =
                  edition.status === "published" &&
                  edition.registration_status === "open";

                return (
                  <Card
                    key={edition.id}
                    className="flex flex-col justify-between border-border/70 bg-card/80"
                  >
                    <CardHeader className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            edition.status === "published"
                              ? "accent"
                              : "outline"
                          }
                        >
                          {edition.status === "published"
                            ? "Publisert"
                            : "Arkivert"}
                        </Badge>
                        <Badge variant="outline">
                          {FORMAT_LABELS[edition.format]}
                        </Badge>
                        {isOpen ? (
                          <Badge
                            variant="default"
                            className="border-emerald-600/30 bg-emerald-600 text-white"
                          >
                            Påmelding åpen
                          </Badge>
                        ) : null}
                      </div>
                      <CardTitle className="text-lg text-foreground">
                        {edition.label}
                      </CardTitle>
                      <CardDescription className="space-y-1">
                        {startsAtLabel ? (
                          <span className="block">
                            Turneringsstart: {startsAtLabel}
                          </span>
                        ) : null}
                        {edition.approved_team_count > 0 ? (
                          <span className="block">
                            {edition.approved_team_count} godkjente lag
                            {(edition.registered_team_count ?? 0) >
                            edition.approved_team_count
                              ? ` (${edition.registered_team_count} påmeldte totalt)`
                              : ""}
                          </span>
                        ) : (edition.registered_team_count ?? 0) > 0 ? (
                          <span className="block">
                            {edition.registered_team_count} påmeldte lag
                          </span>
                        ) : null}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-2">
                        {isOpen ? (
                          <Button asChild size="sm">
                            <Link
                              href={
                                `/competitions/${competition.slug}/${edition.slug}/register` as Route
                              }
                            >
                              Meld på lag
                            </Link>
                          </Button>
                        ) : null}
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={
                              `/competitions/${competition.slug}/${edition.slug}/scoreboard` as Route
                            }
                          >
                            Scoreboard / resultater
                          </Link>
                        </Button>
                        {edition.has_rules ? (
                          <Button asChild size="sm" variant="ghost">
                            <Link
                              href={
                                `/competitions/${competition.slug}/${edition.slug}/rules` as Route
                              }
                            >
                              Reglement
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
