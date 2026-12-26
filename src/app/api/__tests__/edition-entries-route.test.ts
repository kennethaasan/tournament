import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET as listEditionEntries } from "@/app/api/editions/[editionId]/entries/route";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import { competitions, editions, entries, teams } from "@/server/db/schema";
import {
  createCompetitionAdminContext,
  createTeamManagerContext,
  createTestCompetition,
  createTestEdition,
  createTestEntry,
  createTestTeam,
} from "@/test/factories";

vi.mock("@/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/auth")>();
  return {
    ...actual,
    getSession: vi.fn(),
  };
});

const mockGetSession = vi.mocked(getSession);

beforeEach(async () => {
  await db.delete(entries);
  await db.delete(teams);
  await db.delete(editions);
  await db.delete(competitions);
});

describe("GET /api/editions/[editionId]/entries", () => {
  test("returns only the managed team's entry for a team_manager", async () => {
    const competition = createTestCompetition();
    const edition = createTestEdition(competition.id);
    const managedTeam = createTestTeam({ name: "My Team", slug: "my-team" });
    const otherTeam = createTestTeam({
      name: "Other Team",
      slug: "other-team",
    });

    await db.insert(competitions).values(competition);
    await db.insert(editions).values(edition);
    await db.insert(teams).values([managedTeam, otherTeam]);
    await db
      .insert(entries)
      .values([
        createTestEntry(edition.id, managedTeam.id),
        createTestEntry(edition.id, otherTeam.id),
      ]);

    const auth = createTeamManagerContext(managedTeam.id);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/editions/${edition.id}/entries`,
    );
    const response = await listEditionEntries(request, {
      params: Promise.resolve({ editionId: edition.id }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0].team.id).toBe(managedTeam.id);
  });

  test("returns all entries for competition_admin", async () => {
    const competition = createTestCompetition();
    const edition = createTestEdition(competition.id);
    const teamA = createTestTeam({ name: "Team A", slug: "team-a" });
    const teamB = createTestTeam({ name: "Team B", slug: "team-b" });

    await db.insert(competitions).values(competition);
    await db.insert(editions).values(edition);
    await db.insert(teams).values([teamA, teamB]);
    await db
      .insert(entries)
      .values([
        createTestEntry(edition.id, teamA.id),
        createTestEntry(edition.id, teamB.id),
      ]);

    const auth = createCompetitionAdminContext(competition.id);
    mockGetSession.mockResolvedValue(auth as unknown as AuthContext);

    const request = new NextRequest(
      `http://localhost/api/editions/${edition.id}/entries`,
    );
    const response = await listEditionEntries(request, {
      params: Promise.resolve({ editionId: edition.id }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.entries).toHaveLength(2);
    expect(body.entries[0]).toHaveProperty("squad_count", 0);
    expect(body.entries[0].team).toHaveProperty("managers");
    expect(body.entries[0].team).toHaveProperty("contact_name");
  });
});
