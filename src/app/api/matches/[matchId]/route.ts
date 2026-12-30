import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { createProblem } from "@/lib/errors/problem";
import {
  BusinessMetric,
  logger,
  recordBusinessMetric,
} from "@/lib/logger/powertools";
import { MATCH_EVENTS_CONFLICT_TYPE } from "@/lib/matches/problems";
import { createApiHandler } from "@/server/api/handler";
import { userHasRole } from "@/server/auth";
import {
  db,
  type TransactionClient,
  withTransaction,
} from "@/server/db/client";
import { editions, entries, matchEvents, matches } from "@/server/db/schema";
import {
  sendMatchDisputedEmails,
  sendMatchFinalizedEmails,
  sendMatchScheduleChangedEmails,
} from "@/server/email/action-emails";

type RouteParams = {
  matchId: string;
};

type ScoreBreakdownInput = {
  regulation?: number;
  extra_time?: number | null;
  penalties?: number | null;
};

type MatchEventInput = {
  team_side: "home" | "away";
  event_type:
    | "goal"
    | "own_goal"
    | "penalty_goal"
    | "assist"
    | "yellow_card"
    | "red_card";
  minute: number;
  stoppage_time?: number | null;
  squad_member_id?: string | null;
};

type UpdateMatchBody = {
  code?: string | null;
  home_entry_id?: string | null;
  away_entry_id?: string | null;
  home_label?: string | null;
  away_label?: string | null;
  kickoff_at?: string | null;
  venue_id?: string | null;
  status?: "scheduled" | "in_progress" | "finalized" | "disputed";
  score?: {
    home?: ScoreBreakdownInput;
    away?: ScoreBreakdownInput;
  };
  events?: MatchEventInput[];
  admin_notes?: string | null;
  expected?: {
    status?: "scheduled" | "in_progress" | "finalized" | "disputed";
    home_score?: ScoreBreakdownInput;
    away_score?: ScoreBreakdownInput;
    events?: MatchEventInput[];
  };
};

export const GET = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    if (!auth) {
      throw createProblem({
        type: "https://httpstatuses.com/401",
        title: "Autentisering kreves",
        status: 401,
        detail: "Du må være innlogget for å hente kampen.",
      });
    }

    const matchId = Array.isArray(params.matchId)
      ? params.matchId[0]
      : params.matchId;

    if (!matchId) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "MatchId mangler i URLen.",
      });
    }

    const match = await db.query.matches.findFirst({
      where: eq(matches.id, matchId),
    });

    if (!match) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Kamp ikke funnet",
        status: 404,
        detail: "Kampen finnes ikke.",
      });
    }

    const edition = await db.query.editions.findFirst({
      columns: {
        id: true,
        competitionId: true,
      },
      where: eq(editions.id, match.editionId),
    });

    if (!edition) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Utgave ikke funnet",
        status: 404,
        detail: "Utgaven til kampen finnes ikke lenger.",
      });
    }

    const isGlobalAdmin = userHasRole(auth, "global_admin");
    const hasScopedAdmin = auth.user.roles.some(
      (assignment) =>
        assignment.role === "competition_admin" &&
        assignment.scopeType === "competition" &&
        assignment.scopeId === edition.competitionId,
    );

    if (!isGlobalAdmin && !hasScopedAdmin) {
      throw createProblem({
        type: "https://httpstatuses.com/403",
        title: "Ingen tilgang",
        status: 403,
        detail:
          "Du må være global administrator eller konkurranseadministrator for å hente kamper.",
      });
    }

    const events = await db.query.matchEvents.findMany({
      where: eq(matchEvents.matchId, matchId),
    });

    return NextResponse.json(mapMatchToResponse(match, events), {
      status: 200,
    });
  },
  {
    requireAuth: true,
    roles: ["global_admin", "competition_admin"],
  },
);

export const PATCH = createApiHandler<RouteParams>(
  async ({ request, params, auth }) => {
    if (!auth) {
      throw createProblem({
        type: "https://httpstatuses.com/401",
        title: "Autentisering kreves",
        status: 401,
        detail: "Du må være innlogget for å oppdatere kamper.",
      });
    }

    const matchId = Array.isArray(params.matchId)
      ? params.matchId[0]
      : params.matchId;

    if (!matchId) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "MatchId mangler i URLen.",
      });
    }

    const match = await db.query.matches.findFirst({
      where: eq(matches.id, matchId),
    });

    if (!match) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Kamp ikke funnet",
        status: 404,
        detail: "Kampen finnes ikke.",
      });
    }

    const edition = await db.query.editions.findFirst({
      columns: {
        id: true,
        competitionId: true,
      },
      where: eq(editions.id, match.editionId),
    });

    if (!edition) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Utgave ikke funnet",
        status: 404,
        detail: "Utgaven til kampen finnes ikke lenger.",
      });
    }

    const isGlobalAdmin = userHasRole(auth, "global_admin");
    const hasScopedAdmin = auth.user.roles.some(
      (assignment) =>
        assignment.role === "competition_admin" &&
        assignment.scopeType === "competition" &&
        assignment.scopeId === edition.competitionId,
    );

    if (!isGlobalAdmin && !hasScopedAdmin) {
      throw createProblem({
        type: "https://httpstatuses.com/403",
        title: "Ingen tilgang",
        status: 403,
        detail:
          "Du må være global administrator eller konkurranseadministrator for å oppdatere kamper.",
      });
    }

    const payload = (await request.json()) as UpdateMatchBody;

    assertExpectedResult(match, payload);

    const update = await buildMatchUpdate(match, payload);

    await withTransaction(async (tx) => {
      if (Object.keys(update).length > 0) {
        const updatedRows = await tx
          .update(matches)
          .set(update)
          .where(
            payload.score || payload.status
              ? hasUnchangedResult(match)
              : eq(matches.id, matchId),
          )
          .returning({ id: matches.id });

        if (updatedRows.length === 0) {
          throw createResultConflictProblem();
        }
      }

      if (
        payload.events &&
        (await shouldReplaceEvents(tx, matchId, {
          next: payload.events,
          expected: payload.expected?.events,
        }))
      ) {
        await tx.delete(matchEvents).where(eq(matchEvents.matchId, matchId));

        if (payload.events.length > 0) {
          await tx.insert(matchEvents).values(
            payload.events.map((event) => ({
              matchId,
              teamSide: event.team_side,
              eventType: event.event_type,
              minute: event.minute,
              stoppageTime: event.stoppage_time ?? null,
              relatedMemberId: event.squad_member_id ?? null,
              metadata: {},
            })),
          );
        }
      }
    });

    const updatedMatch = await db.query.matches.findFirst({
      where: eq(matches.id, matchId),
    });

    if (!updatedMatch) {
      throw createProblem({
        type: "https://httpstatuses.com/500",
        title: "Ukjent feil",
        status: 500,
        detail: "Kampen ble oppdatert, men kunne ikke hentes etterpå.",
      });
    }

    await sendMatchScheduleChangedEmails({
      previousMatch: match,
      updatedMatch,
    });

    // Without a status in the payload, a new status was set by another request,
    // and that request sends the email.
    if (payload.status && match.status !== updatedMatch.status) {
      if (updatedMatch.status === "finalized") {
        await sendMatchFinalizedEmails({ updatedMatch });
        recordBusinessMetric(BusinessMetric.MATCH_FINALIZED);
        logger.info("match_finalized", {
          matchId: updatedMatch.id,
          editionId: updatedMatch.editionId,
        });
      }

      if (updatedMatch.status === "disputed") {
        await sendMatchDisputedEmails({ updatedMatch });
      }
    }

    const updatedEvents = await db.query.matchEvents.findMany({
      where: eq(matchEvents.matchId, matchId),
    });

    return NextResponse.json(mapMatchToResponse(updatedMatch, updatedEvents), {
      status: 200,
    });
  },
  {
    requireAuth: true,
    roles: ["global_admin", "competition_admin"],
  },
);

export const DELETE = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    if (!auth) {
      throw createProblem({
        type: "https://httpstatuses.com/401",
        title: "Autentisering kreves",
        status: 401,
        detail: "Du må være innlogget for å slette kampen.",
      });
    }

    const matchId = Array.isArray(params.matchId)
      ? params.matchId[0]
      : params.matchId;

    if (!matchId) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "MatchId mangler i URLen.",
      });
    }

    const match = await db.query.matches.findFirst({
      where: eq(matches.id, matchId),
    });

    if (!match) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Kamp ikke funnet",
        status: 404,
        detail: "Kampen finnes ikke.",
      });
    }

    const edition = await db.query.editions.findFirst({
      columns: {
        id: true,
        competitionId: true,
      },
      where: eq(editions.id, match.editionId),
    });

    if (!edition) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Utgave ikke funnet",
        status: 404,
        detail: "Utgaven til kampen finnes ikke lenger.",
      });
    }

    const isGlobalAdmin = userHasRole(auth, "global_admin");
    const hasScopedAdmin = auth.user.roles.some(
      (assignment) =>
        assignment.role === "competition_admin" &&
        assignment.scopeType === "competition" &&
        assignment.scopeId === edition.competitionId,
    );

    if (!isGlobalAdmin && !hasScopedAdmin) {
      throw createProblem({
        type: "https://httpstatuses.com/403",
        title: "Ingen tilgang",
        status: 403,
        detail:
          "Du må være global administrator eller konkurranseadministrator for å slette kamper.",
      });
    }

    await db.delete(matches).where(eq(matches.id, matchId));

    return new NextResponse(null, { status: 204 });
  },
  {
    requireAuth: true,
    roles: ["global_admin", "competition_admin"],
  },
);

function createResultConflictProblem() {
  return createProblem({
    type: "https://tournament.app/problems/matches/result-conflict",
    title: "Kampen er endret på en annen enhet",
    status: 409,
    detail:
      "Endringen din ble ikke lagret. Kontroller resultatet som nå vises, og prøv igjen.",
  });
}

// All events are deleted and inserted again when they are saved. This rejects
// a save that would remove events registered on another device.
async function shouldReplaceEvents(
  tx: TransactionClient,
  matchId: string,
  { next, expected }: { next: MatchEventInput[]; expected?: MatchEventInput[] },
): Promise<boolean> {
  if (!expected) {
    return true;
  }

  // Simultaneous saves must compare with the events one after the other.
  await tx
    .select({ id: matches.id })
    .from(matches)
    .where(eq(matches.id, matchId))
    .for("update");
  const rows = await tx.query.matchEvents.findMany({
    where: eq(matchEvents.matchId, matchId),
  });
  const stored = toEventsKey(
    rows.map((row) => ({
      team_side: row.teamSide,
      event_type: row.eventType,
      minute: row.minute ?? 0,
      stoppage_time: row.stoppageTime,
      squad_member_id: row.relatedMemberId,
    })),
  );

  // Saving the events the match already has is harmless, for example when the
  // response to the first attempt was lost.
  if (stored === toEventsKey(next)) {
    return false;
  }
  if (stored !== toEventsKey(expected)) {
    throw createProblem({
      type: MATCH_EVENTS_CONFLICT_TYPE,
      title: "Målscorere eller kort er endret på en annen enhet",
      status: 409,
      detail:
        "Kampen ble ikke lagret. Kontroller hendelsene som nå vises, og prøv igjen.",
    });
  }
  return true;
}

// Events have no fixed order, and their ids change every time they are saved.
function toEventsKey(events: MatchEventInput[]): string {
  return events
    .map((event) =>
      JSON.stringify([
        event.team_side,
        event.event_type,
        event.minute,
        event.stoppage_time ?? null,
        event.squad_member_id ?? null,
      ]),
    )
    .sort()
    .join();
}

// Rejects changes that are based on an outdated status or score.
function assertExpectedResult(
  match: typeof matches.$inferSelect,
  { expected, score, status }: UpdateMatchBody,
) {
  if (!expected) {
    return;
  }

  // Asking for a status the match already has is harmless.
  const isStatusAlreadySet = !score && status === match.status;

  const comparisons = [
    [isStatusAlreadySet ? undefined : expected.status, match.status],
    [expected.home_score?.regulation, match.homeScore],
    [expected.home_score?.extra_time, match.homeExtraTime],
    [expected.home_score?.penalties, match.homePenalties],
    [expected.away_score?.regulation, match.awayScore],
    [expected.away_score?.extra_time, match.awayExtraTime],
    [expected.away_score?.penalties, match.awayPenalties],
  ];

  if (
    comparisons.some(
      ([expectedValue, storedValue]) =>
        expectedValue !== undefined && expectedValue !== storedValue,
    )
  ) {
    throw createResultConflictProblem();
  }
}

// Matches the row only while it still has the result that the update was
// computed from, so a simultaneous request cannot be overwritten.
function hasUnchangedResult(match: typeof matches.$inferSelect) {
  return and(
    eq(matches.id, match.id),
    eq(matches.status, match.status),
    eq(matches.homeScore, match.homeScore),
    eq(matches.awayScore, match.awayScore),
    match.homeExtraTime === null
      ? isNull(matches.homeExtraTime)
      : eq(matches.homeExtraTime, match.homeExtraTime),
    match.awayExtraTime === null
      ? isNull(matches.awayExtraTime)
      : eq(matches.awayExtraTime, match.awayExtraTime),
    match.homePenalties === null
      ? isNull(matches.homePenalties)
      : eq(matches.homePenalties, match.homePenalties),
    match.awayPenalties === null
      ? isNull(matches.awayPenalties)
      : eq(matches.awayPenalties, match.awayPenalties),
  );
}

async function buildMatchUpdate(
  match: typeof matches.$inferSelect,
  payload: UpdateMatchBody,
): Promise<Partial<typeof matches.$inferInsert>> {
  const update: Partial<typeof matches.$inferInsert> = {};

  if (payload.code !== undefined) {
    const trimmed = payload.code?.trim() ?? "";
    update.code = trimmed.length > 0 ? trimmed : null;
  }

  if (payload.home_label !== undefined || payload.away_label !== undefined) {
    const metadata = toMetadataRecord(match.metadata);
    if (payload.home_label !== undefined) {
      const trimmed = payload.home_label?.trim() ?? "";
      metadata.homeLabel = trimmed.length > 0 ? trimmed : null;
    }
    if (payload.away_label !== undefined) {
      const trimmed = payload.away_label?.trim() ?? "";
      metadata.awayLabel = trimmed.length > 0 ? trimmed : null;
    }
    update.metadata = metadata;
  }

  const requestedHomeEntryId = normalizeOptionalEntryId(payload.home_entry_id);
  const requestedAwayEntryId = normalizeOptionalEntryId(payload.away_entry_id);

  const nextHomeEntryId =
    requestedHomeEntryId !== undefined
      ? requestedHomeEntryId
      : match.homeEntryId;
  const nextAwayEntryId =
    requestedAwayEntryId !== undefined
      ? requestedAwayEntryId
      : match.awayEntryId;

  if (
    requestedHomeEntryId !== undefined ||
    requestedAwayEntryId !== undefined
  ) {
    if (
      nextHomeEntryId &&
      nextAwayEntryId &&
      nextHomeEntryId === nextAwayEntryId
    ) {
      throw createProblem({
        type: "https://tournament.app/problems/matches/duplicate-entry",
        title: "Ugyldig lagvalg",
        status: 400,
        detail: "Hjemme- og bortelag kan ikke være det samme.",
      });
    }

    if (nextHomeEntryId) {
      await assertEntryBelongsToEdition(nextHomeEntryId, match.editionId);
    }
    if (nextAwayEntryId) {
      await assertEntryBelongsToEdition(nextAwayEntryId, match.editionId);
    }

    if (requestedHomeEntryId !== undefined) {
      update.homeEntryId = nextHomeEntryId ?? null;
    }
    if (requestedAwayEntryId !== undefined) {
      update.awayEntryId = nextAwayEntryId ?? null;
    }
  }

  if (payload.kickoff_at !== undefined) {
    if (payload.kickoff_at === null) {
      update.kickoffAt = null;
    } else {
      const kickoffAt = new Date(payload.kickoff_at);
      if (Number.isNaN(kickoffAt.getTime())) {
        throw createProblem({
          type: "https://tournament.app/problems/matches/invalid-kickoff",
          title: "Ugyldig tidspunkt",
          status: 400,
          detail: "Kickoff må være en gyldig dato.",
        });
      }
      update.kickoffAt = kickoffAt;
    }
  }

  if (payload.venue_id !== undefined) {
    update.venueId = payload.venue_id ?? null;
  }

  if (payload.status) {
    update.status = payload.status;
  }

  if (payload.admin_notes !== undefined) {
    update.notes = payload.admin_notes ?? null;
  }

  // Without a score in the payload, these are the stored values.
  const home = normalizeScoreBreakdown(
    match.homeScore ?? 0,
    match.homeExtraTime ?? null,
    match.homePenalties ?? null,
    payload.score?.home,
  );
  const away = normalizeScoreBreakdown(
    match.awayScore ?? 0,
    match.awayExtraTime ?? null,
    match.awayPenalties ?? null,
    payload.score?.away,
  );
  const nextStatus = payload.status ?? match.status;

  if (payload.score) {
    update.homeScore = home.regulation;
    update.homeExtraTime = home.extraTime;
    update.homePenalties = home.penalties;

    update.awayScore = away.regulation;
    update.awayExtraTime = away.extraTime;
    update.awayPenalties = away.penalties;

    const homeExtra = home.extraTime ?? 0;
    const awayExtra = away.extraTime ?? 0;
    const homePenalties = home.penalties ?? 0;
    const awayPenalties = away.penalties ?? 0;
    if (
      nextStatus === "scheduled" &&
      home.regulation === 0 &&
      away.regulation === 0 &&
      homeExtra === 0 &&
      awayExtra === 0 &&
      homePenalties === 0 &&
      awayPenalties === 0
    ) {
      update.homeExtraTime = null;
      update.awayExtraTime = null;
      update.homePenalties = null;
      update.awayPenalties = null;
    }
  }

  if (payload.score || payload.status) {
    if (nextStatus === "finalized" || nextStatus === "disputed") {
      update.outcome = computeOutcome(home, away);
    } else if (payload.status) {
      update.outcome = null;
    }
  }

  return update;
}

function normalizeScoreBreakdown(
  currentRegulation: number,
  currentExtra: number | null,
  currentPenalties: number | null,
  input?: ScoreBreakdownInput,
) {
  const regulation = sanitizeScore(input?.regulation, currentRegulation);
  const extraTime = sanitizeOptionalScore(input?.extra_time, currentExtra);
  const penalties = sanitizeOptionalScore(input?.penalties, currentPenalties);

  return { regulation, extraTime, penalties };
}

function sanitizeScore(incoming: number | undefined, fallback: number): number {
  if (incoming === undefined || incoming === null) {
    return fallback;
  }

  if (!Number.isFinite(incoming) || incoming < 0) {
    throw createProblem({
      type: "https://tournament.app/problems/matches/invalid-score",
      title: "Ugyldig poengsum",
      status: 400,
      detail: "Målsummer må være ikke-negative tall.",
    });
  }

  return Math.trunc(incoming);
}

function sanitizeOptionalScore(
  incoming: number | null | undefined,
  fallback: number | null,
): number | null {
  if (incoming === undefined) {
    return fallback;
  }

  if (incoming === null) {
    return null;
  }

  if (!Number.isFinite(incoming) || incoming < 0) {
    throw createProblem({
      type: "https://tournament.app/problems/matches/invalid-score",
      title: "Ugyldig poengsum",
      status: 400,
      detail: "Målsummer må være ikke-negative tall.",
    });
  }

  return Math.trunc(incoming);
}

function toMetadataRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return { ...(value as Record<string, unknown>) };
}

function normalizeOptionalEntryId(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function computeOutcome(
  home: {
    regulation: number;
    extraTime: number | null;
    penalties: number | null;
  },
  away: {
    regulation: number;
    extraTime: number | null;
    penalties: number | null;
  },
): (typeof matches.$inferInsert)["outcome"] {
  const homeExtra = home.extraTime ?? 0;
  const awayExtra = away.extraTime ?? 0;
  const homePens = home.penalties ?? 0;
  const awayPens = away.penalties ?? 0;
  const homeTotal = home.regulation + homeExtra;
  const awayTotal = away.regulation + awayExtra;

  if (homePens > 0 || awayPens > 0) {
    if (homePens > awayPens) {
      return "home_win";
    }
    if (awayPens > homePens) {
      return "away_win";
    }
  }

  if (homeTotal > awayTotal) {
    return "home_win";
  }

  if (awayTotal > homeTotal) {
    return "away_win";
  }

  return "draw";
}

function mapMatchToResponse(
  match: typeof matches.$inferSelect,
  events: (typeof matchEvents.$inferSelect)[],
) {
  return {
    id: match.id,
    edition_id: match.editionId,
    stage_id: match.stageId,
    group_id: match.groupId,
    code: match.code ?? null,
    round_label: null,
    status: match.status,
    kickoff_at: match.kickoffAt?.toISOString() ?? null,
    venue_id: match.venueId,
    home_entry_id: match.homeEntryId,
    away_entry_id: match.awayEntryId,
    home_score: {
      regulation: match.homeScore ?? 0,
      extra_time: match.homeExtraTime ?? undefined,
      penalties: match.homePenalties ?? undefined,
    },
    away_score: {
      regulation: match.awayScore ?? 0,
      extra_time: match.awayExtraTime ?? undefined,
      penalties: match.awayPenalties ?? undefined,
    },
    outcome: match.outcome ?? null,
    events: events.map((event) => ({
      id: event.id,
      match_id: event.matchId,
      team_side: event.teamSide,
      event_type: event.eventType,
      minute: event.minute ?? 0,
      stoppage_time: event.stoppageTime ?? null,
      squad_member_id: event.relatedMemberId ?? null,
    })),
  };
}

async function assertEntryBelongsToEdition(entryId: string, editionId: string) {
  const entry = await db.query.entries.findFirst({
    columns: { id: true, editionId: true },
    where: eq(entries.id, entryId),
  });

  if (!entry || entry.editionId !== editionId) {
    throw createProblem({
      type: "https://tournament.app/problems/matches/entry-mismatch",
      title: "Ugyldig lag",
      status: 400,
      detail: "Laget tilhører ikke denne utgaven.",
    });
  }
}
