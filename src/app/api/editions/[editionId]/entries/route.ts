import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { createProblem } from "@/lib/errors/problem";
import { serializeEntryPayment } from "@/modules/entries/payment";
import { createApiHandler } from "@/server/api/handler";
import { userHasRole } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  editions,
  entries,
  squadMembers,
  squads,
  teams,
  users,
} from "@/server/db/schema";
import {
  getTeamManagersByTeamIds,
  resolvePrimaryManagerName,
} from "@/server/email/recipients";

type RouteParams = {
  editionId: string;
};

export const GET = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    const editionId = Array.isArray(params.editionId)
      ? params.editionId[0]
      : params.editionId;

    if (!editionId) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "EditionId mangler i URLen.",
      });
    }

    if (!auth) {
      throw createProblem({
        type: "https://httpstatuses.com/401",
        title: "Autentisering kreves",
        status: 401,
        detail: "Du må være innlogget for å hente påmeldinger.",
      });
    }

    const edition = await db.query.editions.findFirst({
      columns: {
        id: true,
        competitionId: true,
      },
      where: eq(editions.id, editionId),
    });

    if (!edition) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Utgave finnes ikke",
        status: 404,
        detail: "Vi fant ikke utgaven du forespurte.",
      });
    }

    const isGlobalAdmin = userHasRole(auth, "global_admin");
    const isCompetitionAdmin = auth.user.roles.some(
      (assignment) =>
        assignment.role === "competition_admin" &&
        assignment.scopeType === "competition" &&
        assignment.scopeId === edition.competitionId,
    );

    const teamManagerScopeIds = auth.user.roles
      .filter(
        (assignment) =>
          assignment.role === "team_manager" &&
          assignment.scopeType === "team" &&
          typeof assignment.scopeId === "string" &&
          assignment.scopeId.length > 0,
      )
      .map((assignment) => assignment.scopeId as string);

    if (
      !isGlobalAdmin &&
      !isCompetitionAdmin &&
      teamManagerScopeIds.length === 0
    ) {
      throw createProblem({
        type: "https://httpstatuses.com/403",
        title: "Ingen tilgang",
        status: 403,
        detail: "Du har ikke tilgang til påmeldinger for denne utgaven.",
      });
    }

    const isAdmin = isGlobalAdmin || isCompetitionAdmin;
    const whereClause = isAdmin
      ? eq(entries.editionId, edition.id)
      : and(
          eq(entries.editionId, edition.id),
          inArray(entries.teamId, teamManagerScopeIds),
        );

    const rows = await db
      .select({
        entryId: entries.id,
        teamId: teams.id,
        teamName: teams.name,
        teamSlug: teams.slug,
        contactName: teams.contactName,
        contactEmail: teams.contactEmail,
        contactPhone: teams.contactPhone,
        status: entries.status,
        notes: entries.notes,
        submittedAt: entries.submittedAt,
        approvedAt: entries.approvedAt,
        rejectedAt: entries.rejectedAt,
        metadata: entries.metadata,
        isPaid: entries.isPaid,
        paymentMarkedAt: entries.paymentMarkedAt,
        paymentMarkedByName: users.fullName,
        paymentMarkedByEmail: users.email,
      })
      .from(entries)
      .leftJoin(users, eq(users.id, entries.paymentMarkedBy))
      .innerJoin(teams, eq(entries.teamId, teams.id))
      .where(whereClause)
      .orderBy(asc(entries.submittedAt));

    const teamIds = rows.map((row) => row.teamId);
    const entryIds = rows.map((row) => row.entryId);

    const [managersByTeam, squadCountRows] = await Promise.all([
      getTeamManagersByTeamIds(teamIds),
      entryIds.length > 0
        ? db
            .select({
              entryId: squads.entryId,
              count: sql<number>`count(${squadMembers.id})::int`,
            })
            .from(squads)
            .leftJoin(squadMembers, eq(squadMembers.squadId, squads.id))
            .where(inArray(squads.entryId, entryIds))
            .groupBy(squads.entryId)
        : Promise.resolve([]),
    ]);

    const squadCountMap = new Map(
      squadCountRows.map((row) => [row.entryId, Number(row.count ?? 0)]),
    );

    const payload = rows.map((row) => {
      const metadata = (row.metadata ?? {}) as Record<string, unknown>;
      const managers = managersByTeam.get(row.teamId) ?? [];
      return {
        entry: {
          id: row.entryId,
          team_id: row.teamId,
          edition_id: edition.id,
          status: row.status,
          notes: row.notes ?? null,
          submitted_at: row.submittedAt?.toISOString() ?? null,
          approved_at: row.approvedAt?.toISOString() ?? null,
          rejected_at: row.rejectedAt?.toISOString() ?? null,
          decision_reason:
            typeof metadata.decision_reason === "string"
              ? metadata.decision_reason
              : null,
        },
        team: {
          id: row.teamId,
          name: row.teamName,
          slug: row.teamSlug,
          contact_name: resolvePrimaryManagerName(row.contactName, managers),
          contact_email: row.contactEmail ?? managers[0]?.email ?? null,
          contact_phone: row.contactPhone ?? null,
          managers: managers.map((manager) => ({
            name: manager.name,
            email: manager.email,
          })),
        },
        squad_count: squadCountMap.get(row.entryId) ?? 0,
        // Team managers use this endpoint too and must not see the payment.
        payment: isAdmin
          ? serializeEntryPayment({
              isPaid: row.isPaid,
              markedAt: row.paymentMarkedAt,
              markedByName: row.paymentMarkedByName ?? row.paymentMarkedByEmail,
            })
          : undefined,
      };
    });

    return NextResponse.json({ entries: payload }, { status: 200 });
  },
  {
    requireAuth: true,
    roles: ["global_admin", "competition_admin", "team_manager"],
  },
);
