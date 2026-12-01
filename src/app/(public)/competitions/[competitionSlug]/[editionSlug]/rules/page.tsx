import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { ProblemError } from "@/lib/errors/problem";
import { getPublicEditionRules } from "@/modules/public/competition-service";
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
  editionSlug: string;
};

type PageProps = {
  params: Promise<PageParams>;
};

export const dynamic = "force-dynamic";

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
    const data = await getPublicEditionRules({
      competitionSlug: resolvedParams.competitionSlug,
      editionSlug: resolvedParams.editionSlug,
    });
    const title = `Reglement · ${data.edition.label}`;
    const description = `Turneringsreglement og kampregler for ${data.edition.label} (${data.competition.name}).`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "article",
      },
    };
  } catch {
    return {
      title: "Reglement",
      description: "Turneringsreglement og kampregler.",
    };
  }
}

export default async function PublicEditionRulesPage({ params }: PageProps) {
  const resolvedParams = await params;

  let data: Awaited<ReturnType<typeof getPublicEditionRules>>;
  try {
    data = await getPublicEditionRules({
      competitionSlug: resolvedParams.competitionSlug,
      editionSlug: resolvedParams.editionSlug,
    });
  } catch (error) {
    if (error instanceof ProblemError && error.problem.status === 404) {
      notFound();
    }
    throw error;
  }

  const { competition, edition, ruleset_notes } = data;
  const startsAtLabel = formatDateTime(edition.starts_at, edition.timezone);
  const isRegistrationOpen =
    edition.status === "published" && edition.registration_status === "open";

  return (
    <main className="page-shell">
      <div className="page-padding mx-auto max-w-4xl space-y-8">
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/competitions/${competition.slug}` as Route}
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              ← {competition.name}
            </Link>
            <Badge variant="outline">Reglement</Badge>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Kampregler for {edition.label}
          </h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {startsAtLabel ? (
              <span>
                Turneringsstart:{" "}
                <strong className="text-foreground">{startsAtLabel}</strong>
              </span>
            ) : null}
            {edition.contact_email ? (
              <span>
                Kontakt:{" "}
                <a
                  href={`mailto:${edition.contact_email}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {edition.contact_email}
                </a>
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            {isRegistrationOpen ? (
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
                Se scoreboard / kampoppsett
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/competitions/${competition.slug}` as Route}>
                Alle utgaver
              </Link>
            </Button>
          </div>
        </header>

        {ruleset_notes && ruleset_notes.trim().length > 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="pt-6">
              <article className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-display prose-headings:scroll-mt-20 prose-a:text-primary">
                <Markdown>{ruleset_notes}</Markdown>
              </article>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg text-foreground">
                Reglement er ikke publisert ennå
              </CardTitle>
              <CardDescription>
                Arrangøren har ikke lagt inn kampregler for {edition.label}{" "}
                ennå.
              </CardDescription>
            </CardHeader>
            {edition.contact_email || edition.contact_phone ? (
              <CardContent className="space-y-1 text-sm text-muted-foreground">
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
        )}
      </div>
    </main>
  );
}
