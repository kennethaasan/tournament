import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import type { Role, RoleScope } from "@/server/auth";
import { db } from "@/server/db/client";
import { entries, userRoles, users } from "@/server/db/schema";

export type TeamManagerInfo = {
  userId: string;
  name: string | null;
  email: string;
};

export async function getRoleEmails(
  role: Role,
  scope: { type: RoleScope; id: string | null },
): Promise<string[]> {
  const predicate = scope.id
    ? and(
        eq(userRoles.role, role),
        eq(userRoles.scopeType, scope.type),
        eq(userRoles.scopeId, scope.id),
      )
    : and(
        eq(userRoles.role, role),
        eq(userRoles.scopeType, scope.type),
        isNull(userRoles.scopeId),
      );

  const rows = await db
    .select({ email: users.email })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(predicate);

  return uniqueEmails(rows.map((row) => row.email));
}

export async function getTeamManagersByTeamIds(
  teamIds: string[],
): Promise<Map<string, TeamManagerInfo[]>> {
  const result = new Map<string, TeamManagerInfo[]>();
  const uniqueIds = Array.from(new Set(teamIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      teamId: userRoles.scopeId,
      userId: users.id,
      name: users.fullName,
      email: users.email,
    })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(
      and(
        eq(userRoles.role, "team_manager"),
        eq(userRoles.scopeType, "team"),
        inArray(userRoles.scopeId, uniqueIds),
      ),
    )
    .orderBy(asc(users.fullName), asc(users.email));

  for (const row of rows) {
    if (!row.teamId) {
      continue;
    }
    const existing = result.get(row.teamId) ?? [];
    if (!existing.some((item) => item.userId === row.userId)) {
      existing.push({
        userId: row.userId,
        name: row.name?.trim() || null,
        email: row.email,
      });
      result.set(row.teamId, existing);
    }
  }

  return result;
}

export function resolvePrimaryManagerName(
  contactName: string | null | undefined,
  managers: Array<{ name: string | null }>,
): string | null {
  const explicit = contactName?.trim();
  if (explicit) {
    return explicit;
  }
  const fromManager = managers.find((manager) => manager.name?.trim())?.name;
  return fromManager?.trim() || null;
}

export async function getTeamManagerEmails(
  teamIds: string[],
): Promise<string[]> {
  if (teamIds.length === 0) {
    return [];
  }

  const rows = await db
    .select({ email: users.email })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(
      and(
        eq(userRoles.role, "team_manager"),
        eq(userRoles.scopeType, "team"),
        inArray(userRoles.scopeId, teamIds),
      ),
    );

  return uniqueEmails(rows.map((row) => row.email));
}

export async function getCompetitionAdminEmails(
  competitionId: string,
): Promise<string[]> {
  return getRoleEmails("competition_admin", {
    type: "competition",
    id: competitionId,
  });
}

export async function getGlobalAdminEmails(): Promise<string[]> {
  return getRoleEmails("global_admin", { type: "global", id: null });
}

export async function getEditionTeamManagerEmails(
  editionId: string,
): Promise<string[]> {
  const teamRows = await db
    .select({ teamId: entries.teamId })
    .from(entries)
    .where(
      and(eq(entries.editionId, editionId), ne(entries.status, "withdrawn")),
    );

  const teamIds = Array.from(
    new Set(teamRows.map((row) => row.teamId).filter(Boolean)),
  );

  return getTeamManagerEmails(teamIds);
}

export function uniqueEmails(
  values: Array<string | null | undefined>,
): string[] {
  const sanitized = values
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => value.length > 0);

  return Array.from(new Set(sanitized));
}
