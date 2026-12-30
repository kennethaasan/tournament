import { and, asc, eq, inArray, or } from "drizzle-orm";
import { createProblem } from "@/lib/errors/problem";
import { parseMatchMetadata } from "@/modules/matches/placeholder";
import {
  db,
  type TransactionClient,
  withTransaction,
} from "@/server/db/client";
import {
  auditLogs,
  type Entry,
  entries,
  groups,
  matchEvents,
  matches,
  teams,
  users,
  venues,
} from "@/server/db/schema";

/**
 * What a withdrawal does with a match:
 * - `delete_unplayed`: the match, which has not been played, is removed.
 * - `delete_played`: the match is removed together with its result. This is a
 *   separate action, so that a match that starts while the administrator is
 *   deciding is not deleted by mistake.
 * - `clear`: the match stays, but the team is taken out of it.
 * - `keep`: the match and its result stay as they are.
 */
export type WithdrawalAction =
  "delete_unplayed" | "delete_played" | "clear" | "keep";

export type WithdrawalMatch = {
  id: string;
  code: string | null;
  groupCode: string | null;
  venueName: string | null;
  kickoffAt: Date | null;
  status: (typeof matches.$inferSelect)["status"];
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  eventCount: number;
  opponentEntryId: string | null;
  opponentName: string | null;
  /** More than one action means that the administrator must choose. */
  allowedActions: WithdrawalAction[];
};

export type WithdrawalDecision = {
  matchId: string;
  action: WithdrawalAction;
};

export type WithdrawEntryResult = {
  entry: Entry;
  /** Opponents in the matches that were removed or lost a team. */
  affectedOpponentEntryIds: string[];
};

type DatabaseExecutor = typeof db | TransactionClient;

const UNKNOWN_TEAM_NAME = "Ikke avklart";

export async function listWithdrawalMatches(
  entry: Pick<Entry, "id" | "editionId">,
  executor: DatabaseExecutor = db,
): Promise<WithdrawalMatch[]> {
  const rows = await executor
    .select({
      match: matches,
      groupCode: groups.code,
      venueName: venues.name,
    })
    .from(matches)
    .leftJoin(groups, eq(groups.id, matches.groupId))
    .leftJoin(venues, eq(venues.id, matches.venueId))
    .where(isEntryMatch(entry))
    .orderBy(asc(matches.kickoffAt), asc(matches.createdAt));

  if (rows.length === 0) {
    return [];
  }

  const entryIds = rows
    .flatMap(({ match }) => [match.homeEntryId, match.awayEntryId])
    .filter((id): id is string => id !== null);

  const [nameRows, eventRows] = await Promise.all([
    executor
      .select({ entryId: entries.id, name: teams.name })
      .from(entries)
      .innerJoin(teams, eq(teams.id, entries.teamId))
      .where(inArray(entries.id, entryIds)),
    executor
      .select({ matchId: matchEvents.matchId })
      .from(matchEvents)
      .where(
        inArray(
          matchEvents.matchId,
          rows.map(({ match }) => match.id),
        ),
      ),
  ]);

  const names = new Map(nameRows.map((row) => [row.entryId, row.name]));

  return rows.map(({ match, groupCode, venueName }) => {
    const metadata = parseMatchMetadata(match.metadata);
    const eventCount = eventRows.filter(
      (row) => row.matchId === match.id,
    ).length;
    const opponentEntryId =
      match.homeEntryId === entry.id ? match.awayEntryId : match.homeEntryId;

    return {
      id: match.id,
      code: match.code,
      groupCode,
      venueName,
      kickoffAt: match.kickoffAt,
      status: match.status,
      homeName:
        names.get(match.homeEntryId ?? "") ??
        metadata.homeLabel ??
        UNKNOWN_TEAM_NAME,
      awayName:
        names.get(match.awayEntryId ?? "") ??
        metadata.awayLabel ??
        UNKNOWN_TEAM_NAME,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      eventCount,
      opponentEntryId,
      opponentName: names.get(opponentEntryId ?? "") ?? null,
      allowedActions: resolveAllowedActions(match, eventCount),
    };
  });
}

/**
 * Withdraws an approved team and applies the administrator's decision for every
 * match the team is part of. The decisions must cover exactly the matches that
 * exist now, so nothing happens to a match the administrator has not seen, or
 * that has started since.
 */
export async function withdrawEntry(input: {
  entryId: string;
  decisions: WithdrawalDecision[];
  actorId: string;
}): Promise<WithdrawEntryResult> {
  return withTransaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(entries)
      .where(eq(entries.id, input.entryId))
      .for("update");

    if (!entry) {
      throw createProblem({
        type: "https://tournament.app/problems/entry-not-found",
        title: "Påmeldingen ble ikke funnet",
        status: 404,
        detail: "Påmeldingen finnes ikke lenger.",
      });
    }

    assertCanBeWithdrawn(entry);

    // Results that are being saved now are either included below or rejected.
    const lockedMatches = await tx
      .select()
      .from(matches)
      .where(isEntryMatch(entry))
      .orderBy(asc(matches.id))
      .for("update");

    const affectedMatches = await listWithdrawalMatches(entry, tx);
    const actions = resolveActions(affectedMatches, input.decisions);
    const idsWithAction = (action: WithdrawalAction) =>
      affectedMatches
        .filter((match) => actions.get(match.id) === action)
        .map((match) => match.id);

    const deletedIds = [
      ...idsWithAction("delete_unplayed"),
      ...idsWithAction("delete_played"),
    ];
    const clearedIds = idsWithAction("clear");
    const now = new Date();

    await writeAuditLog(tx, {
      entry,
      actorId: input.actorId,
      actions,
      lockedMatches,
      deletedIds,
    });

    if (deletedIds.length > 0) {
      await tx.delete(matches).where(inArray(matches.id, deletedIds));
    }

    if (clearedIds.length > 0) {
      await tx
        .update(matches)
        .set({ homeEntryId: null, updatedAt: now })
        .where(
          and(
            inArray(matches.id, clearedIds),
            eq(matches.homeEntryId, entry.id),
          ),
        );
      await tx
        .update(matches)
        .set({ awayEntryId: null, updatedAt: now })
        .where(
          and(
            inArray(matches.id, clearedIds),
            eq(matches.awayEntryId, entry.id),
          ),
        );
    }

    const [updated] = await tx
      .update(entries)
      .set({
        status: "withdrawn",
        metadata: {
          ...(entry.metadata ?? {}),
          withdrawn_by: input.actorId,
          withdrawn_at: now.toISOString(),
        },
        updatedAt: now,
      })
      .where(eq(entries.id, entry.id))
      .returning();

    if (!updated) {
      throw new Error(`Entry ${entry.id} could not be withdrawn`);
    }

    return {
      entry: updated,
      affectedOpponentEntryIds: Array.from(
        new Set(
          affectedMatches
            .filter((match) => actions.get(match.id) !== "keep")
            .map((match) => match.opponentEntryId)
            .filter((id): id is string => id !== null),
        ),
      ),
    };
  });
}

export function assertCanBeWithdrawn(entry: Pick<Entry, "status">) {
  if (entry.status !== "approved") {
    throw createProblem({
      type: "https://tournament.app/problems/entry-withdrawal-not-allowed",
      title: "Laget kan ikke trekkes",
      status: 409,
      detail:
        entry.status === "withdrawn"
          ? "Laget er allerede trukket."
          : "Bare godkjente lag kan trekkes.",
    });
  }
}

function isEntryMatch(entry: Pick<Entry, "id" | "editionId">) {
  return and(
    eq(matches.editionId, entry.editionId),
    or(eq(matches.homeEntryId, entry.id), eq(matches.awayEntryId, entry.id)),
  );
}

function resolveAllowedActions(
  match: typeof matches.$inferSelect,
  eventCount: number,
): WithdrawalAction[] {
  const hasBeenPlayed =
    match.status !== "scheduled" ||
    match.homeScore > 0 ||
    match.awayScore > 0 ||
    match.homeExtraTime !== null ||
    match.awayExtraTime !== null ||
    match.homePenalties !== null ||
    match.awayPenalties !== null ||
    eventCount > 0;

  if (hasBeenPlayed) {
    return ["keep", "delete_played"];
  }

  // Matches without a group are knockout matches, also when their stage is a
  // group stage. Other matches can depend on them, so only the team is removed.
  return match.groupId ? ["delete_unplayed"] : ["clear"];
}

function resolveActions(
  affectedMatches: WithdrawalMatch[],
  decisions: WithdrawalDecision[],
): Map<string, WithdrawalAction> {
  const actions = new Map(
    decisions.map((decision) => [decision.matchId, decision.action]),
  );

  const isUpToDate =
    actions.size === affectedMatches.length &&
    affectedMatches.every((match) => {
      const action = actions.get(match.id);
      return action !== undefined && match.allowedActions.includes(action);
    });

  if (!isUpToDate) {
    throw createProblem({
      type: "https://tournament.app/problems/entry-withdrawal-conflict",
      title: "Kampene er endret",
      status: 409,
      detail:
        "Laget er ikke trukket, fordi kampene er endret siden du åpnet vinduet. Se over kampene på nytt.",
    });
  }

  return actions;
}

// Keeps a copy of the deleted matches, since they cannot be restored otherwise.
async function writeAuditLog(
  tx: TransactionClient,
  input: {
    entry: Entry;
    actorId: string;
    actions: Map<string, WithdrawalAction>;
    lockedMatches: Array<typeof matches.$inferSelect>;
    deletedIds: string[];
  },
) {
  const [actor] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, input.actorId));
  const deletedEvents =
    input.deletedIds.length > 0
      ? await tx
          .select()
          .from(matchEvents)
          .where(inArray(matchEvents.matchId, input.deletedIds))
      : [];

  await tx.insert(auditLogs).values({
    actorId: actor?.id ?? null,
    scopeType: "edition",
    scopeId: input.entry.editionId,
    entityType: "entry",
    entityId: input.entry.id,
    action: "updated",
    metadata: {
      kind: "entry_withdrawn",
      team_id: input.entry.teamId,
      actions: Object.fromEntries(input.actions),
      deleted_matches: input.lockedMatches.filter((match) =>
        input.deletedIds.includes(match.id),
      ),
      deleted_events: deletedEvents,
    },
  });
}
