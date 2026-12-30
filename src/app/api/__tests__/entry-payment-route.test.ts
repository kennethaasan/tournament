import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET as listEditionEntries } from "@/app/api/editions/[editionId]/entries/route";
import { PUT } from "@/app/api/entries/[entryId]/payment/route";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  competitions,
  editions,
  entries,
  teams,
  users,
} from "@/server/db/schema";
import {
  createCompetitionAdminContext,
  createTeamManagerContext,
  createTestCompetition,
  createTestEdition,
  createTestEntry,
  createTestTeam,
} from "@/test/factories";

vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getSession: vi.fn(),
}));

const competition = createTestCompetition();
const edition = createTestEdition(competition.id);
const team = createTestTeam({ name: "Lag", slug: "lag" });
const entry = createTestEntry(edition.id, team.id, { status: "approved" });
const admin = createCompetitionAdminContext(competition.id);
const otherAdmin = createCompetitionAdminContext(competition.id);

function signIn(context: unknown) {
  vi.mocked(getSession).mockResolvedValue(context as AuthContext);
}

async function markPayment(body: unknown, entryId = entry.id) {
  const response = await PUT(
    new NextRequest(`http://localhost/api/entries/${entryId}/payment`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ entryId }) },
  );
  return { status: response.status, body: await response.json() };
}

async function listEntries() {
  const response = await listEditionEntries(
    new NextRequest(`http://localhost/api/editions/${edition.id}/entries`),
    { params: Promise.resolve({ editionId: edition.id }) },
  );
  return (await response.json()).entries;
}

beforeEach(async () => {
  await db.delete(entries);
  await db.delete(teams);
  await db.delete(editions);
  await db.delete(competitions);
  await db.delete(users);

  await db.insert(users).values([
    { id: admin.user.id, email: "admin-a@example.com", fullName: "Admin A" },
    { id: otherAdmin.user.id, email: "admin-b@example.com" },
  ]);
  await db.insert(competitions).values(competition);
  await db.insert(editions).values(edition);
  await db.insert(teams).values(team);
  await db.insert(entries).values(entry);
  signIn(admin);
});

describe("PUT /api/entries/{entryId}/payment", () => {
  test("stores the payment, the time and who marked it", async () => {
    expect((await listEntries())[0].payment).toEqual({
      is_paid: false,
      marked_at: null,
      marked_by_name: null,
    });

    const paid = await markPayment({ is_paid: true });

    expect(paid).toEqual({
      status: 200,
      body: {
        is_paid: true,
        marked_at: expect.any(String),
        marked_by_name: "Admin A",
      },
    });
    expect((await listEntries())[0].payment).toEqual(paid.body);
  });

  test("keeps the first mark when the entry is marked the same way twice", async () => {
    const first = await markPayment({ is_paid: true });
    signIn(otherAdmin);

    expect(await markPayment({ is_paid: true })).toEqual(first);

    const undone = await markPayment({ is_paid: false });
    expect(undone.body).toMatchObject({
      is_paid: false,
      marked_by_name: "admin-b@example.com",
    });
  });

  test("is hidden from team managers, who cannot change it", async () => {
    await markPayment({ is_paid: true });
    signIn(createTeamManagerContext(team.id));

    const [visible] = await listEntries();
    expect(visible.team.id).toBe(team.id);
    expect(JSON.stringify(visible)).not.toMatch(/paid|payment/i);

    expect((await markPayment({ is_paid: false })).status).toBe(403);
    const stored = await db.query.entries.findFirst({
      where: eq(entries.id, entry.id),
    });
    expect(stored?.isPaid).toBe(true);
  });

  test("rejects other competitions' administrators and invalid requests", async () => {
    expect((await markPayment({ is_paid: "ja" })).status).toBe(400);
    expect((await markPayment({}, crypto.randomUUID())).status).toBe(404);

    signIn(createCompetitionAdminContext(crypto.randomUUID()));
    expect((await markPayment({ is_paid: true })).status).toBe(403);
  });
});
