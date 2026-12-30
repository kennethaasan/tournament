import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { DELETE, GET, PATCH } from "@/app/api/matches/[matchId]/route";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  competitions,
  editions,
  entries,
  matchEvents,
  matches,
  stages,
  teams,
  venues,
} from "@/server/db/schema";
import { sendMatchFinalizedEmails } from "@/server/email/action-emails";
import {
  createCompetitionAdminContext,
  createGlobalAdminContext,
} from "@/test/factories";

vi.mock("@/server/email/action-emails", () => ({
  sendMatchScheduleChangedEmails: vi.fn(async () => null),
  sendMatchFinalizedEmails: vi.fn(async () => null),
  sendMatchDisputedEmails: vi.fn(async () => null),
}));

const mockGetSession = vi.mocked(getSession);

const COMPETITION_ID = "00000000-0000-0000-0000-000000000501";
const EDITION_ID = "00000000-0000-0000-0000-000000000502";
const STAGE_ID = "00000000-0000-0000-0000-000000000503";
const VENUE_ID = "00000000-0000-0000-0000-000000000504";
const TEAM_HOME_ID = "00000000-0000-0000-0000-000000000505";
const TEAM_AWAY_ID = "00000000-0000-0000-0000-000000000506";
const ENTRY_HOME_ID = "00000000-0000-0000-0000-000000000507";
const ENTRY_AWAY_ID = "00000000-0000-0000-0000-000000000508";
const MATCH_ID = "00000000-0000-0000-0000-000000000509";

beforeEach(async () => {
  await db.delete(matchEvents);
  await db.delete(matches);
  await db.delete(entries);
  await db.delete(teams);
  await db.delete(venues);
  await db.delete(stages);
  await db.delete(editions);
  await db.delete(competitions);

  await db.insert(competitions).values({
    id: COMPETITION_ID,
    name: "Elite Cup",
    slug: "elite-cup",
    defaultTimezone: "Europe/Oslo",
  });

  await db.insert(editions).values({
    id: EDITION_ID,
    competitionId: COMPETITION_ID,
    label: "2025",
    slug: "2025",
    status: "published",
    format: "round_robin",
    timezone: "Europe/Oslo",
  });

  await db.insert(stages).values({
    id: STAGE_ID,
    editionId: EDITION_ID,
    name: "Group Stage",
    stageType: "group",
    orderIndex: 1,
  });

  await db.insert(venues).values({
    id: VENUE_ID,
    competitionId: COMPETITION_ID,
    editionId: EDITION_ID,
    name: "Main Arena",
    slug: "main-arena",
  });

  await db.insert(teams).values([
    { id: TEAM_HOME_ID, name: "Vikings", slug: "vikings" },
    { id: TEAM_AWAY_ID, name: "Ravens", slug: "ravens" },
  ]);

  await db.insert(entries).values([
    { id: ENTRY_HOME_ID, editionId: EDITION_ID, teamId: TEAM_HOME_ID },
    { id: ENTRY_AWAY_ID, editionId: EDITION_ID, teamId: TEAM_AWAY_ID },
  ]);

  await db.insert(matches).values({
    id: MATCH_ID,
    editionId: EDITION_ID,
    stageId: STAGE_ID,
    homeEntryId: ENTRY_HOME_ID,
    awayEntryId: ENTRY_AWAY_ID,
    venueId: VENUE_ID,
    kickoffAt: new Date(Date.now() + 60_000),
    status: "scheduled",
  });

  await db.insert(matchEvents).values({
    matchId: MATCH_ID,
    teamSide: "home",
    eventType: "goal",
    minute: 10,
    metadata: {},
  });
});

function patchMatch(payload: Record<string, unknown>) {
  const auth = createCompetitionAdminContext(COMPETITION_ID);
  mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

  return PATCH(
    new NextRequest(`http://localhost/api/matches/${MATCH_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
    { params: Promise.resolve({ matchId: MATCH_ID }) },
  );
}

function findStoredMatch() {
  return db.query.matches.findFirst({ where: eq(matches.id, MATCH_ID) });
}

describe("matches route", () => {
  test("GET returns match details with events", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(`http://localhost/api/matches/${MATCH_ID}`);
    const response = await GET(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });

    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.id).toBe(MATCH_ID);
    expect(body.events).toHaveLength(1);
  });

  test("GET returns null kickoff for unscheduled matches", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    await db
      .update(matches)
      .set({ kickoffAt: null })
      .where(eq(matches.id, MATCH_ID));

    const request = new NextRequest(`http://localhost/api/matches/${MATCH_ID}`);
    const response = await GET(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });

    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.kickoff_at).toBeNull();
  });

  test("PATCH updates match details and recomputes outcome", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const payload = {
      code: "M-01",
      kickoff_at: new Date(Date.now() + 120_000).toISOString(),
      venue_id: VENUE_ID,
      status: "finalized",
      home_entry_id: ENTRY_HOME_ID,
      away_entry_id: ENTRY_AWAY_ID,
      score: {
        home: { regulation: 2, extra_time: 1, penalties: 4 },
        away: { regulation: 2, extra_time: 0, penalties: 3 },
      },
      events: [
        {
          team_side: "home",
          event_type: "goal",
          minute: 12,
        },
      ],
      admin_notes: "Oppdatert",
    };

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      },
    );

    const response = await PATCH(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("finalized");
    expect(body.outcome).toBe("home_win");
    expect(body.events).toHaveLength(1);
  });

  test("PATCH recomputes outcome when score changes after finalization", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const finalizeRequest = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: "finalized",
          score: {
            home: { regulation: 2 },
            away: { regulation: 0 },
          },
        }),
      },
    );

    const finalizeResponse = await PATCH(finalizeRequest, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });
    const finalizedBody = await finalizeResponse.json();

    expect(finalizeResponse.status).toBe(200);
    expect(finalizedBody.outcome).toBe("home_win");

    const correctionRequest = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          score: {
            home: { regulation: 1 },
            away: { regulation: 3 },
          },
        }),
      },
    );

    const correctionResponse = await PATCH(correctionRequest, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });
    const correctedBody = await correctionResponse.json();

    expect(correctionResponse.status).toBe(200);
    expect(correctedBody.outcome).toBe("away_win");
  });

  test("PATCH allows assigning one team when the other side is still a placeholder", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    await db
      .update(matches)
      .set({
        homeEntryId: null,
        awayEntryId: null,
        metadata: {
          homeLabel: "Vinner kvartfinale 1",
          awayLabel: "Vinner kvartfinale 2",
        },
      })
      .where(eq(matches.id, MATCH_ID));

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          home_entry_id: ENTRY_HOME_ID,
        }),
      },
    );

    const response = await PATCH(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.home_entry_id).toBe(ENTRY_HOME_ID);
    expect(body.away_entry_id).toBeNull();
  });

  test("PATCH normalizes empty team values to null", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          away_entry_id: "",
        }),
      },
    );

    const response = await PATCH(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.home_entry_id).toBe(ENTRY_HOME_ID);
    expect(body.away_entry_id).toBeNull();
  });

  test("DELETE removes a match for scoped competition admins", async () => {
    const auth = createCompetitionAdminContext(COMPETITION_ID);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "DELETE",
      },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });

    expect(response.status).toBe(204);

    const storedMatch = await db.query.matches.findFirst({
      where: eq(matches.id, MATCH_ID),
    });
    expect(storedMatch).toBeUndefined();

    const storedEvents = await db.query.matchEvents.findMany({
      where: eq(matchEvents.matchId, MATCH_ID),
    });
    expect(storedEvents).toHaveLength(0);
  });

  test("DELETE removes a match for global admins", async () => {
    const auth = createGlobalAdminContext();
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "DELETE",
      },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });

    expect(response.status).toBe(204);

    const storedMatch = await db.query.matches.findFirst({
      where: eq(matches.id, MATCH_ID),
    });
    expect(storedMatch).toBeUndefined();
  });

  test("DELETE rejects competition admins outside the edition scope", async () => {
    const auth = createCompetitionAdminContext(
      "00000000-0000-0000-0000-000000000000",
    );
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/matches/${MATCH_ID}`,
      {
        method: "DELETE",
      },
    );
    const response = await DELETE(request, {
      params: Promise.resolve({ matchId: MATCH_ID }),
    });

    expect(response.status).toBe(403);

    const storedMatch = await db.query.matches.findFirst({
      where: eq(matches.id, MATCH_ID),
    });
    expect(storedMatch?.id).toBe(MATCH_ID);
  });
});

describe("matches route with results registered on two devices", () => {
  beforeEach(async () => {
    // Device A has registered 2-1. Device B still shows an older version.
    await db
      .update(matches)
      .set({ status: "in_progress", homeScore: 2, awayScore: 1 })
      .where(eq(matches.id, MATCH_ID));
  });

  test("finalizing without a score keeps the stored score and sets the outcome", async () => {
    const response = await patchMatch({ status: "finalized" });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("finalized");
    expect(body.home_score.regulation).toBe(2);
    expect(body.away_score.regulation).toBe(1);
    expect(body.outcome).toBe("home_win");
    expect(sendMatchFinalizedEmails).toHaveBeenCalledTimes(1);
    expect(sendMatchFinalizedEmails).toHaveBeenCalledWith({
      updatedMatch: expect.objectContaining({ homeScore: 2, awayScore: 1 }),
    });
  });

  test("finalizing without a score uses stored penalties for the outcome", async () => {
    await db
      .update(matches)
      .set({ homeScore: 1, awayScore: 1, homePenalties: 3, awayPenalties: 4 })
      .where(eq(matches.id, MATCH_ID));

    const response = await patchMatch({ status: "finalized" });

    expect(response.status).toBe(200);
    expect((await response.json()).outcome).toBe("away_win");
  });

  test("reopening without a score keeps the stored score and clears the outcome", async () => {
    await db
      .update(matches)
      .set({ status: "finalized", outcome: "home_win" })
      .where(eq(matches.id, MATCH_ID));

    const response = await patchMatch({ status: "in_progress" });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.home_score.regulation).toBe(2);
    expect(body.outcome).toBeNull();
  });

  test("rejects a score based on an outdated result", async () => {
    const response = await patchMatch({
      score: { home: { regulation: 1 }, away: { regulation: 0 } },
      expected: {
        status: "in_progress",
        home_score: { regulation: 0 },
        away_score: { regulation: 0 },
      },
    });
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.title).toBe("Kampen er endret på en annen enhet");

    const stored = await findStoredMatch();
    expect(stored?.homeScore).toBe(2);
    expect(stored?.awayScore).toBe(1);
  });

  test("accepts a score based on the stored result", async () => {
    const response = await patchMatch({
      score: { home: { regulation: 3 }, away: { regulation: 1 } },
      expected: {
        status: "in_progress",
        home_score: { regulation: 2, extra_time: null, penalties: null },
        away_score: { regulation: 1, extra_time: null, penalties: null },
      },
    });

    expect(response.status).toBe(200);
    expect((await findStoredMatch())?.homeScore).toBe(3);
  });

  test("does not reopen a match that was finalized on another device", async () => {
    await db
      .update(matches)
      .set({ status: "finalized", outcome: "home_win" })
      .where(eq(matches.id, MATCH_ID));

    const response = await patchMatch({
      status: "in_progress",
      expected: { status: "scheduled" },
    });

    expect(response.status).toBe(409);
    expect((await findStoredMatch())?.status).toBe("finalized");
  });

  test("finalizing a match that is already finalized is a no-op without a new email", async () => {
    await db
      .update(matches)
      .set({ status: "finalized", outcome: "home_win" })
      .where(eq(matches.id, MATCH_ID));

    const response = await patchMatch({
      status: "finalized",
      expected: { status: "in_progress" },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.outcome).toBe("home_win");
    expect(sendMatchFinalizedEmails).not.toHaveBeenCalled();
  });
});

describe("matches route with goals and cards registered on two devices", () => {
  const storedGoal = { team_side: "home", event_type: "goal", minute: 10 };
  const goalFromA = { team_side: "home", event_type: "goal", minute: 20 };
  const cardFromB = { team_side: "away", event_type: "red_card", minute: 30 };

  async function findStoredMinutes() {
    const rows = await db.query.matchEvents.findMany({
      where: eq(matchEvents.matchId, MATCH_ID),
    });
    return rows
      .map((row) => row.minute)
      .sort((left, right) => (left ?? 0) - (right ?? 0));
  }

  test("the second device cannot overwrite what the first one saved", async () => {
    const first = await patchMatch({
      events: [storedGoal, goalFromA],
      expected: { events: [storedGoal] },
    });
    expect(first.status).toBe(200);

    const second = await patchMatch({
      events: [storedGoal, cardFromB],
      expected: { events: [storedGoal] },
    });
    expect(second.status).toBe(409);
    expect((await second.json()).title).toBe(
      "Målscorere eller kort er endret på en annen enhet",
    );
    expect(await findStoredMinutes()).toEqual([10, 20]);

    // Based on the stored events, in any order, both devices are kept.
    const retry = await patchMatch({
      events: [storedGoal, goalFromA, cardFromB],
      expected: { events: [goalFromA, storedGoal] },
    });
    expect(retry.status).toBe(200);
    expect(await findStoredMinutes()).toEqual([10, 20, 30]);
  });

  test("accepts the same save twice", async () => {
    const payload = {
      events: [storedGoal, goalFromA],
      expected: { events: [storedGoal] },
    };

    expect((await patchMatch(payload)).status).toBe(200);
    expect((await patchMatch(payload)).status).toBe(200);
    expect(await findStoredMinutes()).toEqual([10, 20]);
  });

  test("still replaces the events when no version is given", async () => {
    const response = await patchMatch({ events: [cardFromB] });

    expect(response.status).toBe(200);
    expect(await findStoredMinutes()).toEqual([30]);
  });
});
