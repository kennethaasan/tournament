import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ProblemError } from "@/lib/errors/problem";
import { extractMarkdownSummary } from "@/lib/utils/markdown";
import { getPublicRegistrationInfo } from "@/modules/public/registration-service";
import { getSessionFromHeaders } from "@/server/auth";
import { PublicRegistrationForm } from "./registration-form";

type PageParams = {
  competitionSlug: string;
  editionSlug: string;
};

type PageProps = {
  params: Promise<PageParams>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const resolvedParams = await params;

  try {
    const info = await getPublicRegistrationInfo({
      competitionSlug: resolvedParams.competitionSlug,
      editionSlug: resolvedParams.editionSlug,
    });

    const title = `Påmelding · ${info.edition.label}`;
    const startsAtLabel = info.edition.starts_at
      ? new Intl.DateTimeFormat("nb-NO", {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: info.edition.timezone || "Europe/Oslo",
        }).format(new Date(info.edition.starts_at))
      : null;
    const baseDescription = startsAtLabel
      ? `Meld på lag til ${info.edition.label} (${info.competition.name}). Turneringsstart: ${startsAtLabel}.`
      : `Meld på lag til ${info.edition.label} (${info.competition.name}).`;
    const summary = extractMarkdownSummary(info.competition.description, 160);
    const description = summary
      ? `${baseDescription} ${summary}`
      : baseDescription;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
      },
    };
  } catch {
    return {
      title: "Lagpåmelding",
      description: "Meld på lag til turneringen.",
    };
  }
}

export default async function PublicRegistrationPage({ params }: PageProps) {
  const resolvedParams = await params;

  let info: Awaited<ReturnType<typeof getPublicRegistrationInfo>>;
  try {
    info = await getPublicRegistrationInfo({
      competitionSlug: resolvedParams.competitionSlug,
      editionSlug: resolvedParams.editionSlug,
    });
  } catch (error) {
    if (error instanceof ProblemError && error.problem.status === 404) {
      notFound();
    }
    throw error;
  }

  const session = await getSessionFromHeaders(await headers());

  return (
    <PublicRegistrationForm
      info={info}
      initialUser={
        session
          ? {
              email: session.user.email,
              name: session.user.name,
            }
          : null
      }
    />
  );
}
