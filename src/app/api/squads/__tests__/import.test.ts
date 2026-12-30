import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/squads/[squadId]/members/import/route";
import { GET } from "@/app/api/squads/[squadId]/members/route";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  auditLogs,
  competitions,
  editions,
  entries,
  matchEvents,
  matches,
  persons,
  squadMembers,
  squads,
  stages,
  teamMemberships,
  teams,
} from "@/server/db/schema";
import {
  createCompetitionAdminContext,
  createTeamManagerContext,
} from "@/test/factories";

vi.mock("@/server/auth");
vi.mock("@/server/email/action-emails", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/action-emails")>()),
  sendTeamManagerChangeEmails: vi.fn(),
}));

const uuid = (suffix: number) =>
  `00000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;

const COMPETITION_ID = uuid(1);
const EDITION_ID = uuid(2);
const TEAM_ID = uuid(3);
const ENTRY_ID = uuid(4);
const SQUAD_ID = uuid(5);
const OLA = { person: uuid(11), membership: uuid(12), member: uuid(13) };
const KARI = { person: uuid(21), membership: uuid(22), member: uuid(23) };
const PER = { person: uuid(31), membership: uuid(32) };

beforeEach(async () => {
  await db.delete(auditLogs);
  await db.delete(competitions);
  await db.delete(teams);
  await db.delete(persons);

  await db.insert(competitions).values({
    id: COMPETITION_ID,
    name: "Testcup",
    slug: "testcup",
    defaultTimezone: "UTC",
  });
  await db.insert(editions).values({
    id: EDITION_ID,
    competitionId: COMPETITION_ID,
    label: "2026",
    slug: "2026",
    status: "published",
    format: "round_robin",
    timezone: "UTC",
  });
  await db.insert(teams).values({ id: TEAM_ID, name: "Lag", slug: "lag" });
  await db.insert(entries).values({
    id: ENTRY_ID,
    editionId: EDITION_ID,
    teamId: TEAM_ID,
    status: "approved",
  });
  await db.insert(squads).values({ id: SQUAD_ID, entryId: ENTRY_ID });
  await db.insert(persons).values([
    { id: OLA.person, firstName: "Ola", lastName: "Nordmann" },
    { id: KARI.person, firstName: "Kari", lastName: "Hansen" },
    { id: PER.person, firstName: "Per", lastName: "Olsen" },
  ]);
  await db.insert(teamMemberships).values(
    [OLA, KARI, PER].map(({ person, membership }) => ({
      id: membership,
      teamId: TEAM_ID,
      personId: person,
    })),
  );
  await db.insert(squadMembers).values([
    {
      id: OLA.member,
      squadId: SQUAD_ID,
      personId: OLA.person,
      membershipId: OLA.membership,
      jerseyNumber: 7,
      position: "Keeper",
    },
    {
      id: KARI.member,
      squadId: SQUAD_ID,
      personId: KARI.person,
      membershipId: KARI.membership,
      jerseyNumber: 8,
    },
  ]);

  signIn(createCompetitionAdminContext(COMPETITION_ID));
});

function signIn(context: unknown) {
  vi.mocked(getSession).mockResolvedValue(context as AuthContext);
}

async function save(body: unknown) {
  const response = await POST(
    new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members/import`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ squadId: SQUAD_ID }) },
  );
  return { status: response.status, body: await response.json() };
}

async function readSquad() {
  const rows = await db
    .select({
      name: persons.lastName,
      number: squadMembers.jerseyNumber,
    })
    .from(squadMembers)
    .innerJoin(persons, eq(persons.id, squadMembers.personId));
  return Object.fromEntries(rows.map((row) => [row.name, row.number]));
}

async function registerGoalFor(memberId: string) {
  const [stage] = await db
    .insert(stages)
    .values({
      editionId: EDITION_ID,
      name: "Grunnspill",
      stageType: "group",
      orderIndex: 1,
    })
    .returning();
  const [match] = await db
    .insert(matches)
    .values({ editionId: EDITION_ID, stageId: stage?.id ?? "" })
    .returning();
  await db.insert(matchEvents).values({
    matchId: match?.id ?? "",
    teamSide: "home",
    eventType: "goal",
    relatedMemberId: memberId,
  });
}

const NEW_PLAYER = {
  person: { first_name: "Anne", last_name: "Berg" },
  jersey_number: 10,
};
const UNCHANGED = { Nordmann: 7, Hansen: 8 };

describe("POST /api/squads/{squadId}/members/import", () => {
  it("adds, renumbers and removes players together", async () => {
    const result = await save({
      players: [
        { member_id: OLA.member, jersey_number: 9 },
        { membership_id: PER.membership, jersey_number: 8 },
        NEW_PLAYER,
      ],
      remove: [{ member_id: KARI.member }],
    });

    expect(result).toEqual({
      status: 200,
      body: { added: 2, updated: 1, removed: 1 },
    });
    expect(await readSquad()).toEqual({ Nordmann: 9, Olsen: 8, Berg: 10 });
    const ola = await db.query.squadMembers.findFirst({
      where: eq(squadMembers.id, OLA.member),
    });
    expect(ola?.position).toBe("Keeper");
    expect(await db.query.teamMemberships.findMany()).toHaveLength(4);
  });

  it("lets two players swap numbers and keeps numbers that are left out", async () => {
    await save({
      players: [
        { member_id: OLA.member, jersey_number: 8 },
        { member_id: KARI.member, jersey_number: 7 },
      ],
    });
    expect(await readSquad()).toEqual({ Nordmann: 8, Hansen: 7 });

    await save({ players: [{ member_id: OLA.member }] });
    expect(await readSquad()).toEqual({ Nordmann: 8, Hansen: 7 });
  });

  it("saves nothing when a number is used twice", async () => {
    const result = await save({
      players: [
        { ...NEW_PLAYER, jersey_number: 11 },
        { membership_id: PER.membership, jersey_number: 8 },
      ],
    });

    expect(result.status).toBe(409);
    expect(result.body.detail).toBe("Nummer 8: Per Olsen og Kari Hansen.");
    expect(await readSquad()).toEqual(UNCHANGED);
    expect(await db.query.persons.findMany()).toHaveLength(3);
  });

  it("does not add a player twice", async () => {
    const samePlayer = {
      person: { first_name: "KARI", last_name: "Hansen" },
      jersey_number: 12,
    };
    expect((await save({ players: [samePlayer] })).status).toBe(409);
    expect((await save({ players: [NEW_PLAYER, NEW_PLAYER] })).status).toBe(
      409,
    );
    expect(await readSquad()).toEqual(UNCHANGED);

    const confirmed = await save({
      players: [{ ...samePlayer, allow_same_name: true }],
    });
    expect(confirmed.body.added).toBe(1);
  });

  it("saving the same list again changes nothing", async () => {
    const list = {
      players: [{ membership_id: PER.membership, jersey_number: 4 }],
    };
    await save(list);
    expect((await save(list)).body).toEqual({
      added: 0,
      updated: 0,
      removed: 0,
    });
  });

  it("removes a scorer only after confirmation", async () => {
    await registerGoalFor(KARI.member);

    const listed = await GET(
      new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members`),
      { params: Promise.resolve({ squadId: SQUAD_ID }) },
    );
    const { members } = await listed.json();
    expect(
      Object.fromEntries(
        members.map((member: { id: string; event_count: number }) => [
          member.id,
          member.event_count,
        ]),
      ),
    ).toEqual({ [OLA.member]: 0, [KARI.member]: 1 });

    const refused = await save({
      players: [NEW_PLAYER],
      remove: [{ member_id: KARI.member }],
    });
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toContain("Kari Hansen");
    expect(await readSquad()).toEqual(UNCHANGED);

    const confirmed = await save({
      players: [NEW_PLAYER],
      remove: [{ member_id: KARI.member, confirm_events: true }],
    });
    expect(confirmed.status).toBe(200);
    expect(await readSquad()).toEqual({ Nordmann: 7, Berg: 10 });
  });

  it("lets a team manager with a locked squad only add players", async () => {
    await db
      .update(squads)
      .set({ lockedAt: new Date() })
      .where(eq(squads.id, SQUAD_ID));
    signIn(createTeamManagerContext(TEAM_ID));

    for (const body of [
      { players: [NEW_PLAYER], remove: [{ member_id: KARI.member }] },
      { players: [NEW_PLAYER, { member_id: OLA.member, jersey_number: 1 }] },
    ]) {
      expect((await save(body)).status).toBe(403);
      expect(await readSquad()).toEqual(UNCHANGED);
    }

    const allowed = await save({
      players: [{ member_id: OLA.member, jersey_number: 7 }, NEW_PLAYER],
    });
    expect(allowed.status).toBe(200);
    // One notice for the whole list, not one per player.
    const logs = await db.query.auditLogs.findMany();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.metadata).toMatchObject({
      action: "squad_list_imported",
      summary: "La inn spillerliste. Lagt til: Anne Berg",
    });
  });

  it("rejects other teams' managers and players", async () => {
    const foreign = await save({
      players: [{ membership_id: uuid(99), jersey_number: 1 }],
    });
    expect(foreign.status).toBe(409);

    signIn(createTeamManagerContext(uuid(98)));
    expect((await save({ players: [NEW_PLAYER] })).status).toBe(403);
  });

  it("rejects a list without full names or with invalid numbers", async () => {
    for (const player of [
      { person: { first_name: "Anne", last_name: " " } },
      { ...NEW_PLAYER, jersey_number: 1000 },
      {},
    ]) {
      expect((await save({ players: [player] })).status).toBe(400);
    }
  });
});
