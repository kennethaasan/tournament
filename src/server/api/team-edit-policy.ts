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
  canRename: boolean;
  reason: string | null;
  renameReason: string | null;
  renameDeadlineAt: Date | null;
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

const RENAME_DEADLINE_EXPIRED_MESSAGE =
  "Påmeldingsfristen har utløpt. Lagnavnet kan kun endres av turneringsadministrator.";

function resolveRenamePolicy(options: {
  isAdmin: boolean;
  isLockedForManager: boolean;
  lockReasonMessage: string | null;
  registrationDeadlines: Array<Date | null>;
  now: Date;
}): {
  canRename: boolean;
  renameReason: string | null;
  renameDeadlineAt: Date | null;
} {
  if (options.isAdmin) {
    return {
      canRename: true,
      renameReason: null,
      renameDeadlineAt: null,
    };
  }

  const validDeadlines = options.registrationDeadlines.filter(
    (deadline): deadline is Date =>
      deadline instanceof Date && !Number.isNaN(deadline.getTime()),
  );

  const expiredDeadlines = validDeadlines
    .filter((deadline) => options.now > deadline)
    .sort((left, right) => left.getTime() - right.getTime());

  if (expiredDeadlines[0]) {
    return {
      canRename: false,
      renameReason: RENAME_DEADLINE_EXPIRED_MESSAGE,
      renameDeadlineAt: expiredDeadlines[0],
    };
  }

  const upcomingDeadlines = validDeadlines
    .filter((deadline) => options.now <= deadline)
    .sort((left, right) => left.getTime() - right.getTime());

  if (options.isLockedForManager) {
    return {
      canRename: false,
      renameReason:
        options.lockReasonMessage ??
        LOCK_REASON_MESSAGES.tournament_in_progress,
      renameDeadlineAt: upcomingDeadlines[0] ?? null,
    };
  }

  return {
    canRename: true,
    renameReason: null,
    renameDeadlineAt: upcomingDeadlines[0] ?? null,
  };
}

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
      registrationClosesAt: editions.registrationClosesAt,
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
  const reason =
    isLockedForManager && lockReason ? LOCK_REASON_MESSAGES[lockReason] : null;
  const renamePolicy = resolveRenamePolicy({
    isAdmin,
    isLockedForManager,
    lockReasonMessage: reason,
    registrationDeadlines: [row.registrationClosesAt ?? null],
    now,
  });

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
    canRename: renamePolicy.canRename,
    reason,
    renameReason: renamePolicy.renameReason,
    renameDeadlineAt: renamePolicy.renameDeadlineAt,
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
      canRename: true,
      reason: null,
      renameReason: null,
      renameDeadlineAt: null,
      lockedEditions: [],
    };
  }

  const rows = await db
    .select({
      editionId: editions.id,
      editionLabel: editions.label,
      registrationClosesAt: editions.registrationClosesAt,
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
      canRename: true,
      reason: null,
      renameReason: null,
      renameDeadlineAt: null,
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
      canRename: true,
      reason: null,
      renameReason: null,
      renameDeadlineAt: null,
      lockedEditions: [],
    };
  }

  const editionIds = Array.from(new Set(rows.map((row) => row.editionId)));
  const startedEditions = await getStartedEditionIds(editionIds, now);

  const lockedEditions: LockedEditionInfo[] = [];
  const nonAdminDeadlines: Array<Date | null> = [];
  for (const row of rows) {
    if (isCompetitionOrGlobalAdmin(auth, row.competitionId)) {
      continue;
    }

    nonAdminDeadlines.push(row.registrationClosesAt ?? null);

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
  const reason = primaryLock
    ? LOCK_REASON_MESSAGES[primaryLock.lockReason]
    : null;
  const renamePolicy = resolveRenamePolicy({
    isAdmin: false,
    isLockedForManager,
    lockReasonMessage: reason,
    registrationDeadlines: nonAdminDeadlines,
    now,
  });

  return {
    isAdmin: false,
    isLockedForManager,
    canAdd: true,
    canModify: !isLockedForManager,
    canRename: renamePolicy.canRename,
    reason,
    renameReason: renamePolicy.renameReason,
    renameDeadlineAt: renamePolicy.renameDeadlineAt,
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

export function assertCanRenameTeam(policy: TeamEditPolicy): void {
  if (policy.canRename) {
    return;
  }

  throw createProblem({
    type: "https://tournament.app/problems/team/rename-locked",
    title: "Lagnavnet er låst",
    status: 403,
    detail: policy.renameReason ?? RENAME_DEADLINE_EXPIRED_MESSAGE,
  });
}

export function serializeEditPolicy(policy: TeamEditPolicy) {
  return {
    is_admin: policy.isAdmin,
    is_locked_for_manager: policy.isLockedForManager,
    can_add: policy.canAdd,
    can_modify: policy.canModify,
    can_rename: policy.canRename,
    reason: policy.reason,
    rename_reason: policy.renameReason,
    rename_deadline_at: policy.renameDeadlineAt?.toISOString() ?? null,
  };
}
