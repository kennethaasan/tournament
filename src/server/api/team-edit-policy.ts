import { and, eq, inArray, lte, or } from "drizzle-orm";
import { createProblem } from "@/lib/errors/problem";
import type { AuthContext } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  competitions,
  editionSettings,
  editions,
  entries,
  matches,
  squads,
} from "@/server/db/schema";

export type LockReasonCode = "squad_locked" | "tournament_in_progress";

export type LockedEditionInfo = {
  editionId: string;
  editionLabel: string;
  competitionId: string;
  competitionName: string;
  lockReason: LockReasonCode;
};

export type TeamEditPolicy = {
  isAdmin: boolean;
  isLockedForManager: boolean;
  canAdd: boolean;
  canModify: boolean;
  reason: string | null;
  lockedEditions: LockedEditionInfo[];
};

export type SquadEditPolicy = TeamEditPolicy & {
  squadId: string;
  entryId: string;
  teamId: string;
  editionId: string;
  editionLabel: string;
  competitionId: string;
  competitionName: string;
  lockedAt: Date | null;
};

const LOCK_REASON_MESSAGES: Record<LockReasonCode, string> = {
  squad_locked:
    "Troppen er låst av turneringsadministrator. Du kan fortsatt legge til nye spillere, men eksisterende spillere og detaljer kan kun endres av administrator.",
  tournament_in_progress:
    "Turneringen har startet. Du kan fortsatt legge til nye spillere, men eksisterende spillere og lagdetaljer kan kun endres av turneringsadministrator.",
};

export function isGlobalAdmin(auth: AuthContext | null): boolean {
  return (
    auth?.user.roles.some((assignment) => assignment.role === "global_admin") ??
    false
  );
}

export function isCompetitionOrGlobalAdmin(
  auth: AuthContext | null,
  competitionId: string,
): boolean {
  if (!auth) {
    return false;
  }

  if (isGlobalAdmin(auth)) {
    return true;
  }

  return auth.user.roles.some(
    (assignment) =>
      assignment.role === "competition_admin" &&
      assignment.scopeType === "competition" &&
      assignment.scopeId === competitionId,
  );
}

async function getStartedEditionIds(
  editionIds: string[],
  now: Date,
): Promise<Set<string>> {
  if (editionIds.length === 0) {
    return new Set();
  }

  const rows = await db
    .select({ editionId: matches.editionId })
    .from(matches)
    .where(
      and(
        inArray(matches.editionId, editionIds),
        or(
          inArray(matches.status, ["in_progress", "finalized", "disputed"]),
          and(eq(matches.status, "scheduled"), lte(matches.kickoffAt, now)),
        ),
      ),
    );

  return new Set(rows.map((row) => row.editionId));
}

function extractTournamentStartsAt(input: unknown): Date | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const value =
    record.tournament_starts_at ??
    record.tournamentStartsAt ??
    record.starts_at ??
    record.startsAt ??
    null;

  if (typeof value !== "string") {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function resolveLockReason(options: {
  squadLockedAt: Date | null;
  startsAt: Date | null;
  tournamentStarted: boolean;
  now: Date;
}): LockReasonCode | null {
  if (options.squadLockedAt) {
    return "squad_locked";
  }

  if (options.tournamentStarted) {
    return "tournament_in_progress";
  }

  if (options.startsAt && options.now >= options.startsAt) {
    return "tournament_in_progress";
  }

  return null;
}

export async function getSquadEditPolicy(
  squadId: string,
  auth: AuthContext,
  now: Date = new Date(),
): Promise<SquadEditPolicy> {
  const rows = await db
    .select({
      squadId: squads.id,
      squadLockedAt: squads.lockedAt,
      entryId: entries.id,
      teamId: entries.teamId,
      editionId: editions.id,
      editionLabel: editions.label,
      competitionId: competitions.id,
      competitionName: competitions.name,
      registrationRequirements: editionSettings.registrationRequirements,
    })
    .from(squads)
    .innerJoin(entries, eq(squads.entryId, entries.id))
    .innerJoin(editions, eq(entries.editionId, editions.id))
    .innerJoin(competitions, eq(editions.competitionId, competitions.id))
    .leftJoin(editionSettings, eq(editionSettings.editionId, editions.id))
    .where(eq(squads.id, squadId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw createProblem({
      type: "https://tournament.app/problems/squad-not-found",
      title: "Troppen ble ikke funnet",
      status: 404,
      detail: "Troppen finnes ikke lenger.",
    });
  }

  const isAdmin = isCompetitionOrGlobalAdmin(auth, row.competitionId);
  const startedEditions = await getStartedEditionIds([row.editionId], now);
  const lockReason = resolveLockReason({
    squadLockedAt: row.squadLockedAt ?? null,
    startsAt: extractTournamentStartsAt(row.registrationRequirements),
    tournamentStarted: startedEditions.has(row.editionId),
    now,
  });

  const lockedEditions: LockedEditionInfo[] = lockReason
    ? [
        {
          editionId: row.editionId,
          editionLabel: row.editionLabel,
          competitionId: row.competitionId,
          competitionName: row.competitionName,
          lockReason,
        },
      ]
    : [];

  const isLockedForManager = !isAdmin && lockReason !== null;

  return {
    squadId: row.squadId,
    entryId: row.entryId,
    teamId: row.teamId,
    editionId: row.editionId,
    editionLabel: row.editionLabel,
    competitionId: row.competitionId,
    competitionName: row.competitionName,
    lockedAt: row.squadLockedAt ?? null,
    isAdmin,
    isLockedForManager,
    canAdd: true,
    canModify: !isLockedForManager,
    reason:
      isLockedForManager && lockReason
        ? LOCK_REASON_MESSAGES[lockReason]
        : null,
    lockedEditions,
  };
}

export async function getTeamEditPolicy(
  teamId: string,
  auth: AuthContext,
  now: Date = new Date(),
): Promise<TeamEditPolicy> {
  if (isGlobalAdmin(auth)) {
    return {
      isAdmin: true,
      isLockedForManager: false,
      canAdd: true,
      canModify: true,
      reason: null,
      lockedEditions: [],
    };
  }

  const rows = await db
    .select({
      editionId: editions.id,
      editionLabel: editions.label,
      competitionId: competitions.id,
      competitionName: competitions.name,
      squadLockedAt: squads.lockedAt,
      registrationRequirements: editionSettings.registrationRequirements,
    })
    .from(entries)
    .innerJoin(editions, eq(entries.editionId, editions.id))
    .innerJoin(competitions, eq(editions.competitionId, competitions.id))
    .leftJoin(editionSettings, eq(editionSettings.editionId, editions.id))
    .leftJoin(squads, eq(squads.entryId, entries.id))
    .where(
      and(
        eq(entries.teamId, teamId),
        inArray(entries.status, ["pending", "approved"]),
      ),
    );

  if (rows.length === 0) {
    return {
      isAdmin: false,
      isLockedForManager: false,
      canAdd: true,
      canModify: true,
      reason: null,
      lockedEditions: [],
    };
  }

  const managedAsAdmin = rows.every((row) =>
    isCompetitionOrGlobalAdmin(auth, row.competitionId),
  );
  if (managedAsAdmin) {
    return {
      isAdmin: true,
      isLockedForManager: false,
      canAdd: true,
      canModify: true,
      reason: null,
      lockedEditions: [],
    };
  }

  const editionIds = Array.from(new Set(rows.map((row) => row.editionId)));
  const startedEditions = await getStartedEditionIds(editionIds, now);

  const lockedEditions: LockedEditionInfo[] = [];
  for (const row of rows) {
    if (isCompetitionOrGlobalAdmin(auth, row.competitionId)) {
      continue;
    }

    const lockReason = resolveLockReason({
      squadLockedAt: row.squadLockedAt ?? null,
      startsAt: extractTournamentStartsAt(row.registrationRequirements),
      tournamentStarted: startedEditions.has(row.editionId),
      now,
    });

    if (lockReason) {
      lockedEditions.push({
        editionId: row.editionId,
        editionLabel: row.editionLabel,
        competitionId: row.competitionId,
        competitionName: row.competitionName,
        lockReason,
      });
    }
  }

  const primaryLock = lockedEditions[0];
  const isLockedForManager = Boolean(primaryLock);

  return {
    isAdmin: false,
    isLockedForManager,
    canAdd: true,
    canModify: !isLockedForManager,
    reason: primaryLock ? LOCK_REASON_MESSAGES[primaryLock.lockReason] : null,
    lockedEditions,
  };
}

export function assertCanModifyTeamOrSquad(policy: TeamEditPolicy): void {
  if (policy.canModify) {
    return;
  }

  throw createProblem({
    type: "https://tournament.app/problems/roster/modification-locked",
    title: "Endringer er låst",
    status: 403,
    detail:
      policy.reason ??
      "Turneringen er i gang. Eksisterende spillere og lagdetaljer kan kun endres av turneringsadministrator.",
  });
}

export function serializeEditPolicy(policy: TeamEditPolicy) {
  return {
    is_admin: policy.isAdmin,
    is_locked_for_manager: policy.isLockedForManager,
    can_add: policy.canAdd,
    can_modify: policy.canModify,
    reason: policy.reason,
  };
}
