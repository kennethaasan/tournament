import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  DELETE as deleteEntryRoute,
  PATCH as reviewEntryRoute,
} from "@/app/api/entries/[entryId]/route";
import { GET, POST } from "@/app/api/entries/[entryId]/withdrawal/route";
import type { components } from "@/lib/api/generated/openapi";
import { getPublicScoreboard } from "@/modules/public/scoreboard-service";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  auditLogs,
  competitions,
  editions,
  entries,
  groups,
  matchEvents,
  matches,
  stages,
  teams,
  userRoles,
  users,
} from "@/server/db/schema";
import { sendEmailBestEffort } from "@/server/email/send-email";
import {
  createCompetitionAdminContext,
  createTeamManagerContext,
} from "@/test/factories";

vi.mock("@/server/email/send-email", () => ({
  sendEmailBestEffort: vi.fn(async () => ({ status: "sent" })),
}));

type Preview = components["schemas"]["EntryWithdrawalPreview"];
type RequestBody = components["schemas"]["WithdrawEntryRequest"];

const id = (suffix: number) =>
  `00000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;

const COMPETITION_ID = id(1);
const EDITION_ID = id(2);
const GROUP_STAGE_ID = id(3);
const KNOCKOUT_STAGE_ID = id(4);
const GROUP_ID = id(5);
const MANAGER_ID = id(6);
const TEAMS = { leaving: id(11), north: id(12), south: id(13) };
const ENTRIES = { leaving: id(21), north: id(22), south: id(23) };
const MATCHES = {
  unplayed: id(31),
  finalized: id(32),
  knockout: id(33),
  unrelated: id(34),
};

const mockGetSession = vi.mocked(getSession);
const mockSendEmail = vi.mocked(sendEmailBestEffort);

beforeEach(async () => {
  await db.execute(sql`
    TRUNCATE TABLE competitions, teams, users, audit_logs, matches CASCADE;
  `);

  await db.insert(competitions).values({
    id: COMPETITION_ID,
    name: "Elite Cup",
    slug: "elite-cup",
    defaultTimezone: "Europe/Oslo",
  });
  await db.insert(editions).values({
    id: EDITION_ID,
    competitionId: COMPETITION_ID,
    label: "2026",
    slug: "2026",
    status: "published",
    format: "round_robin",
    timezone: "Europe/Oslo",
    contactPhone: "00000000",
  });
  await db.insert(stages).values([
    {
      id: GROUP_STAGE_ID,
      editionId: EDITION_ID,
      name: "Gruppespill",
      stageType: "group",
      orderIndex: 1,
    },
    {
      id: KNOCKOUT_STAGE_ID,
      editionId: EDITION_ID,
      name: "Sluttspill",
      stageType: "knockout",
      orderIndex: 2,
    },
  ]);
  await db
    .insert(groups)
    .values({ id: GROUP_ID, stageId: GROUP_STAGE_ID, code: "A", name: "A" });
  await db.insert(teams).values([
    {
      id: TEAMS.leaving,
      name: "Leaving",
      slug: "leaving",
      contactEmail: "leaving@example.com",
    },
    {
      id: TEAMS.north,
      name: "North",
      slug: "north",
      contactEmail: "north@example.com",
    },
    { id: TEAMS.south, name: "South", slug: "south" },
  ]);
  await db
    .insert(users)
    .values({ id: MANAGER_ID, email: "south@example.com", fullName: "South" });
  await db.insert(userRoles).values({
    userId: MANAGER_ID,
    role: "team_manager",
    scopeType: "team",
    scopeId: TEAMS.south,
  });
  await db.insert(entries).values(
    (["leaving", "north", "south"] as const).map((team) => ({
      id: ENTRIES[team],
      editionId: EDITION_ID,
      teamId: TEAMS[team],
      status: "approved" as const,
    })),
  );
  const groupMatch = {
    editionId: EDITION_ID,
    stageId: GROUP_STAGE_ID,
    groupId: GROUP_ID,
  };
  await db.insert(matches).values([
    {
      ...groupMatch,
      id: MATCHES.unplayed,
      homeEntryId: ENTRIES.leaving,
      awayEntryId: ENTRIES.north,
    },
    {
      ...groupMatch,
      id: MATCHES.finalized,
      homeEntryId: ENTRIES.south,
      awayEntryId: ENTRIES.leaving,
      status: "finalized",
      homeScore: 2,
      awayScore: 1,
      outcome: "home_win",
    },
    {
      id: MATCHES.knockout,
      editionId: EDITION_ID,
      stageId: KNOCKOUT_STAGE_ID,
      homeEntryId: ENTRIES.leaving,
      metadata: { homeLabel: "Vinner gruppe A", awayLabel: "Vinner gruppe B" },
    },
    {
      ...groupMatch,
      id: MATCHES.unrelated,
      homeEntryId: ENTRIES.north,
      awayEntryId: ENTRIES.south,
    },
  ]);
  await db.insert(matchEvents).values({
    matchId: MATCHES.finalized,
    teamSide: "home",
    eventType: "goal",
    minute: 3,
  });

  signInAs(createCompetitionAdminContext(COMPETITION_ID));
});

function signInAs(context: unknown) {
  mockGetSession.mockResolvedValue(context as AuthContext);
}

const routeContext = { params: Promise.resolve({ entryId: ENTRIES.leaving }) };

function createRequest(method: string, body?: unknown) {
  return new NextRequest("http://localhost/api/entries", {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function withdraw(body: RequestBody) {
  return POST(createRequest("POST", body), routeContext);
}

async function fetchPreview(): Promise<Preview> {
  const response = await GET(createRequest("GET"), routeContext);
  expect(response.status).toBe(200);
  return response.json();
}

const decisions = (
  finalized: "keep" | "delete_played",
): RequestBody["matches"] => [
  { match_id: MATCHES.unplayed, action: "delete_unplayed" },
  { match_id: MATCHES.finalized, action: finalized },
  { match_id: MATCHES.knockout, action: "clear" },
];

async function listMatchIds() {
  const rows = await db.select({ id: matches.id }).from(matches);
  return rows.map((row) => row.id).sort();
}

async function findEntryStatus() {
  const entry = await db.query.entries.findFirst({
    where: eq(entries.id, ENTRIES.leaving),
  });
  return entry?.status;
}

function getScoreboard() {
  return getPublicScoreboard({
    competitionSlug: "elite-cup",
    editionSlug: "2026",
  });
}

describe("withdrawing a team", () => {
  test("previews the affected matches and the suggested message", async () => {
    const preview = await fetchPreview();

    expect(
      Object.fromEntries(
        preview.matches.map((match) => [match.id, match.allowed_actions]),
      ),
    ).toEqual({
      [MATCHES.unplayed]: ["delete_unplayed"],
      [MATCHES.finalized]: ["keep", "delete_played"],
      [MATCHES.knockout]: ["clear"],
    });
    expect(
      preview.matches.find((match) => match.id === MATCHES.finalized),
    ).toMatchObject({
      home_name: "South",
      away_name: "Leaving",
      home_score: 2,
      away_score: 1,
      event_count: 1,
      opponent_name: "South",
      opponent_emails: ["south@example.com"],
    });
    expect(preview.notification.subject).toContain("Leaving har trukket seg");
    expect(preview.notification.message).toContain("tlf: 00000000");
  });

  test("treats a match with a registered goal as played, even when it was never started", async () => {
    await db
      .update(matches)
      .set({ homeScore: 1 })
      .where(eq(matches.id, MATCHES.unplayed));

    const preview = await fetchPreview();

    expect(
      preview.matches.find((match) => match.id === MATCHES.unplayed)
        ?.allowed_actions,
    ).toEqual(["keep", "delete_played"]);
  });

  test("never deletes an unplayed match without a group, even in a group stage", async () => {
    await db
      .update(matches)
      .set({ stageId: GROUP_STAGE_ID })
      .where(eq(matches.id, MATCHES.knockout));

    const preview = await fetchPreview();

    expect(
      preview.matches.find((match) => match.id === MATCHES.knockout)
        ?.allowed_actions,
    ).toEqual(["clear"]);
  });

  test("removes the team from the table when all its matches are deleted", async () => {
    const response = await withdraw({ matches: decisions("delete_played") });

    expect(response.status).toBe(200);
    expect((await response.json()).entry.status).toBe("withdrawn");
    expect(await listMatchIds()).toEqual([MATCHES.knockout, MATCHES.unrelated]);

    const knockout = await db.query.matches.findFirst({
      where: eq(matches.id, MATCHES.knockout),
    });
    expect(knockout?.homeEntryId).toBeNull();

    const scoreboard = await getScoreboard();
    expect(
      scoreboard.tables[0]?.standings.map((row) => row.entryId).sort(),
    ).toEqual([ENTRIES.north, ENTRIES.south]);
    expect(scoreboard.entries.map((entry) => entry.name)).toEqual([
      "North",
      "South",
    ]);
    expect(
      scoreboard.matches.find((match) => match.id === MATCHES.knockout)?.home
        .name,
    ).toBe("Vinner gruppe A");
  });

  test("lets results that are kept count in the table", async () => {
    const response = await withdraw({ matches: decisions("keep") });

    expect(response.status).toBe(200);
    const scoreboard = await getScoreboard();
    expect(scoreboard.matches.map((match) => match.id)).toContain(
      MATCHES.finalized,
    );
    expect(
      scoreboard.tables[0]?.standings.find(
        (row) => row.entryId === ENTRIES.south,
      )?.points,
    ).toBe(3);
    expect(
      scoreboard.entries.find((entry) => entry.id === ENTRIES.leaving)?.status,
    ).toBe("withdrawn");
  });

  test("keeps a copy of deleted matches in the audit log", async () => {
    await withdraw({ matches: decisions("delete_played") });

    const [log] = await db.select().from(auditLogs);
    const metadata = log?.metadata as {
      deleted_matches: Array<{ id: string }>;
      deleted_events: unknown[];
    };
    expect(log?.entityId).toBe(ENTRIES.leaving);
    expect(metadata.deleted_matches.map((match) => match.id).sort()).toEqual([
      MATCHES.unplayed,
      MATCHES.finalized,
    ]);
    expect(metadata.deleted_events).toHaveLength(1);
  });

  test.each([
    ["group", MATCHES.unplayed],
    ["knockout", MATCHES.knockout],
  ])(
    "changes nothing when a %s match was started after the dialog was opened",
    async (_type, matchId) => {
      await db
        .update(matches)
        .set({ status: "in_progress" })
        .where(eq(matches.id, matchId));

      const response = await withdraw({ matches: decisions("delete_played") });

      expect(response.status).toBe(409);
      expect(await findEntryStatus()).toBe("approved");
      expect(await listMatchIds()).toHaveLength(4);
    },
  );

  test("changes nothing when a played match has no decision", async () => {
    const response = await withdraw({
      matches: decisions("keep").filter(
        (decision) => decision.match_id !== MATCHES.finalized,
      ),
    });

    expect(response.status).toBe(409);
    expect(await findEntryStatus()).toBe("approved");
    expect(await listMatchIds()).toHaveLength(4);
  });

  test("sends no email unless it is requested", async () => {
    const response = await withdraw({ matches: decisions("delete_played") });

    expect((await response.json()).emails).toBeNull();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  test("sends the approved text to opponents of changed matches only", async () => {
    const response = await withdraw({
      matches: decisions("keep"),
      notification: { subject: "Emne", message: "Hei!\n\nA < B" },
    });

    expect((await response.json()).emails).toEqual({
      sent: 1,
      failed: 0,
      skipped: 0,
    });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const email = mockSendEmail.mock.calls[0]?.[0];
    expect(email).toMatchObject({
      toEmail: "north@example.com",
      subject: "Emne",
      textBody: "Hei!\n\nA < B",
    });
    expect(email?.htmlBody).toContain("<p>A &lt; B</p>");
  });

  test("only withdraws approved teams, and only once", async () => {
    expect(
      (await withdraw({ matches: decisions("delete_played") })).status,
    ).toBe(200);
    expect((await withdraw({ matches: [] })).status).toBe(409);

    await db
      .update(entries)
      .set({ status: "pending" })
      .where(eq(entries.id, ENTRIES.leaving));
    expect((await GET(createRequest("GET"), routeContext)).status).toBe(409);
  });

  test("is not available to team managers", async () => {
    signInAs(createTeamManagerContext(TEAMS.leaving));

    expect((await GET(createRequest("GET"), routeContext)).status).toBe(403);
    expect(
      (await withdraw({ matches: decisions("delete_played") })).status,
    ).toBe(403);
    expect(await findEntryStatus()).toBe("approved");
  });
});

describe("reviewing and deleting a withdrawn team", () => {
  test("never sends the rejection email", async () => {
    await withdraw({ matches: decisions("delete_played") });

    const response = await reviewEntryRoute(
      createRequest("PATCH", { status: "rejected" }),
      routeContext,
    );

    expect((await response.json()).status).toBe("withdrawn");
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  test("does not accept withdrawn as a review status", async () => {
    const response = await reviewEntryRoute(
      createRequest("PATCH", { status: "withdrawn" }),
      routeContext,
    );

    expect(response.status).toBe(400);
    expect(await findEntryStatus()).toBe("approved");
  });

  test("cannot delete the entry while it has results", async () => {
    await withdraw({ matches: decisions("keep") });
    expect(
      (await deleteEntryRoute(createRequest("DELETE"), routeContext)).status,
    ).toBe(409);

    await db.delete(matches).where(eq(matches.id, MATCHES.finalized));
    expect(
      (await deleteEntryRoute(createRequest("DELETE"), routeContext)).status,
    ).toBe(204);
  });
});
