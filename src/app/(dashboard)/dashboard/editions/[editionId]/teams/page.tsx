import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isCompetitionOrGlobalAdmin } from "@/server/api/team-edit-policy";
import { getSessionFromHeaders } from "@/server/auth";
import { db } from "@/server/db/client";
import { editions } from "@/server/db/schema";
import { EditionTeamsDashboard } from "./teams-dashboard";

type PageProps = {
  params: Promise<{
    editionId?: string;
  }>;
};

export const metadata: Metadata = {
  title: "Lag og tropp",
  description: "Administrer lagene som er påmeldt denne utgaven.",
};

export default async function EditionTeamsPage({ params }: PageProps) {
  const resolvedParams = await params;
  const editionId = resolvedParams.editionId;
  if (!editionId) {
    notFound();
  }

  const [auth, edition] = await Promise.all([
    getSessionFromHeaders(await headers()),
    db.query.editions.findFirst({
      columns: { competitionId: true },
      where: eq(editions.id, editionId),
    }),
  ]);
  if (!edition) {
    notFound();
  }

  return (
    <EditionTeamsDashboard
      editionId={editionId}
      canWithdrawTeams={
        auth !== null && isCompetitionOrGlobalAdmin(auth, edition.competitionId)
      }
    />
  );
}
