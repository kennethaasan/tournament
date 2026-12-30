import { and, eq, inArray, or } from "drizzle-orm";
import { logger } from "@/lib/logger/powertools";
import { isCompetitionOrGlobalAdmin } from "@/server/api/team-edit-policy";
import type { AuthContext } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  auditLogs,
  competitions,
  editions,
  entries,
  notifications,
  teams,
  userRoles,
  users,
} from "@/server/db/schema";
import { sendTeamManagerChangeEmails } from "@/server/email/action-emails";

export type TeamManagerChangeAction =
  | "team_updated"
  | "roster_member_added"
  | "roster_member_updated"
  | "roster_member_removed"
  | "squad_member_added"
  | "squad_member_updated"
  | "squad_member_removed"
  | "squad_list_imported";

export type NotifyTeamManagerChangeInput = {
  auth: AuthContext;
  teamId: string;
  editionId?: string | null;
  action: TeamManagerChangeAction;
  summary: string;
  duringLockedTournament: boolean;
  details?: Record<string, unknown>;
};

const ACTION_TITLES: Record<TeamManagerChangeAction, string> = {
  team_updated: "Lagdetaljer oppdatert av lagleder",
  roster_member_added: "Ny spiller lagt til i stall av lagleder",
  roster_member_updated: "Spiller i stall oppdatert av lagleder",
  roster_member_removed: "Spiller fjernet fra stall av lagleder",
  squad_member_added: "Ny spiller lagt til i tropp av lagleder",
  squad_member_updated: "Spiller i tropp oppdatert av lagleder",
  squad_member_removed: "Spiller fjernet fra tropp av lagleder",
  squad_list_imported: "Spillerliste lagt inn av lagleder",
};

function toAuditAction(
  action: TeamManagerChangeAction,
): "created" | "updated" | "deleted" {
  if (action === "roster_member_added" || action === "squad_member_added") {
    return "created";
  }
  if (action === "roster_member_removed" || action === "squad_member_removed") {
    return "deleted";
  }
  return "updated";
}

export async function notifyAdminsOfTeamManagerChange(
  input: NotifyTeamManagerChangeInput,
): Promise<void> {
  try {
    const team = await db.query.teams.findFirst({
      columns: { id: true, name: true },
      where: eq(teams.id, input.teamId),
    });

    if (!team) {
      return;
    }

    const entryWhere = input.editionId
      ? and(
          eq(entries.teamId, input.teamId),
          eq(entries.editionId, input.editionId),
        )
      : and(
          eq(entries.teamId, input.teamId),
          inArray(entries.status, ["pending", "approved"]),
        );

    const affectedEntries = await db
      .select({
        entryId: entries.id,
        editionId: editions.id,
        editionLabel: editions.label,
        competitionId: competitions.id,
        competitionName: competitions.name,
      })
      .from(entries)
      .innerJoin(editions, eq(entries.editionId, editions.id))
      .innerJoin(competitions, eq(editions.competitionId, competitions.id))
      .where(entryWhere);

    if (affectedEntries.length === 0) {
      return;
    }

    // Only notify for competitions where the acting user is NOT a tournament/global admin
    const externalEntries = affectedEntries.filter(
      (entry) => !isCompetitionOrGlobalAdmin(input.auth, entry.competitionId),
    );

    if (externalEntries.length === 0) {
      return;
    }

    // Check if actor exists in users table before writing actorId to audit_logs FK
    const actorExists = await db.query.users.findFirst({
      columns: { id: true },
      where: eq(users.id, input.auth.user.id),
    });

    for (const entry of externalEntries) {
      const adminRoles = await db
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .where(
          or(
            eq(userRoles.role, "global_admin"),
            and(
              eq(userRoles.role, "competition_admin"),
              eq(userRoles.scopeType, "competition"),
              eq(userRoles.scopeId, entry.competitionId),
            ),
          ),
        );

      const adminUserIds = Array.from(
        new Set(
          adminRoles
            .map((row) => row.userId)
            .filter((userId) => userId !== input.auth.user.id),
        ),
      );

      const title = input.duringLockedTournament
        ? `${ACTION_TITLES[input.action]} (under turnering)`
        : ACTION_TITLES[input.action];

      const payload = {
        kind: "team_manager_change",
        action: input.action,
        title,
        summary: input.summary,
        team_id: team.id,
        team_name: team.name,
        edition_id: entry.editionId,
        edition_label: entry.editionLabel,
        competition_id: entry.competitionId,
        competition_name: entry.competitionName,
        actor_id: input.auth.user.id,
        actor_name: input.auth.user.name ?? null,
        actor_email: input.auth.user.email,
        during_locked_tournament: input.duringLockedTournament,
        details: input.details ?? {},
      };

      if (adminUserIds.length > 0) {
        await db.insert(notifications).values(
          adminUserIds.map((userId) => ({
            userId,
            type: "entry_status" as const,
            payload,
          })),
        );
      }

      await db.insert(auditLogs).values({
        actorId: actorExists ? input.auth.user.id : null,
        scopeType: "team",
        scopeId: team.id,
        entityType: "entry",
        entityId: entry.entryId,
        action: toAuditAction(input.action),
        metadata: payload,
      });

      await sendTeamManagerChangeEmails({
        competitionId: entry.competitionId,
        competitionName: entry.competitionName,
        editionId: entry.editionId,
        editionLabel: entry.editionLabel,
        teamId: team.id,
        teamName: team.name,
        actorName: input.auth.user.name ?? null,
        actorEmail: input.auth.user.email,
        summary: input.summary,
        duringLockedTournament: input.duringLockedTournament,
      });
    }
  } catch (error) {
    logger.error("notify_admins_team_manager_change_failed", {
      error,
      teamId: input.teamId,
      editionId: input.editionId,
      action: input.action,
    });
  }
}
