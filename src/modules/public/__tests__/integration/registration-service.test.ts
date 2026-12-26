import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ProblemError } from "@/lib/errors/problem";
import {
  getPublicRegistrationInfo,
  registerPublicTeam,
} from "@/modules/public/registration-service";
import { type AuthContext, auth } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  accounts,
  competitions,
  editionSettings,
  editions,
  entries,
  sessions,
  squads,
  teams,
  userRoles,
  users,
} from "@/server/db/schema";
import {
  createTestCompetition,
  createTestEdition,
  createTestEditionSettings,
} from "@/test/factories";

vi.mock("better-auth/next-js", () => ({
  nextCookies: vi.fn(() => ({})),
}));

vi.mock("@/server/email/action-emails", () => ({
  sendEntrySubmittedEmails: vi.fn().mockResolvedValue(null),
}));

const COMPETITION_ID = "00000000-0000-0000-0000-000000000701";
const EDITION_ID = "00000000-0000-0000-0000-000000000702";

beforeEach(async () => {
  await db.delete(squads);
  await db.delete(entries);
  await db.delete(userRoles);
  await db.delete(teams);
  await db.delete(editionSettings);
  await db.delete(editions);
  await db.delete(competitions);
  await db.delete(sessions);
  await db.delete(accounts);
  await db.delete(users);

  await db.insert(competitions).values(
    createTestCompetition({
      id: COMPETITION_ID,
      name: "Vanvikan Julecup",
      slug: "vanvikan-julecup",
      description: "Årets julecup i Vanvikan.",
    }),
  );

  await db.insert(editions).values(
    createTestEdition(COMPETITION_ID, {
      id: EDITION_ID,
      label: "Vanvikan Julecup 2026",
      slug: "2026",
      format: "hybrid",
      status: "published",
      registrationOpensAt: new Date(Date.now() - 3600_000),
      registrationClosesAt: new Date(Date.now() + 3600_000 * 24),
    }),
  );

  await db.insert(editionSettings).values(
    createTestEditionSettings(EDITION_ID, {
      registrationRequirements: { entries_locked_at: null },
    }),
  );
});

describe("public registration service", () => {
  test("returns open registration metadata for a published edition", async () => {
    const info = await getPublicRegistrationInfo({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
    });

    expect(info.competition.name).toBe("Vanvikan Julecup");
    expect(info.edition.label).toBe("Vanvikan Julecup 2026");
    expect(info.edition.registration_status).toBe("open");
  });

  test("returns 404 for unpublished draft editions", async () => {
    await db
      .update(editions)
      .set({ status: "draft" })
      .where(eq(editions.id, EDITION_ID));

    await expect(
      getPublicRegistrationInfo({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2026",
      }),
    ).rejects.toMatchObject({
      problem: { status: 404 },
    });
  });

  test("auto-creates a user, grants team_manager role, and creates pending entry + squad for a new email", async () => {
    const result = await registerPublicTeam({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
      teamName: "Vanvikan Oldboys",
      contactName: "Ola Nordmann",
      contactEmail: "Ola@Example.NO",
      contactPhone: "+47 900 11 222",
      notes: "Spiller gjerne tidlig",
      auth: null,
      requestHeaders: new Headers(),
    });

    expect(result.team.name).toBe("Vanvikan Oldboys");
    expect(result.team.slug).toBe("vanvikan-julecup-2026-vanvikan-oldboys");
    expect(result.entry.status).toBe("pending");
    expect(result.squad.entry_id).toBe(result.entry.id);
    expect(result.account).toEqual({
      email: "ola@example.no",
      created: true,
      authenticated: true,
      has_custom_password: false,
    });
    expect(result.dashboard_urls.squad).toBe(
      `/dashboard/editions/${EDITION_ID}/teams/${result.team.id}/squad`,
    );

    const createdUser = await db.query.users.findFirst({
      where: eq(users.email, "ola@example.no"),
    });
    expect(createdUser).toBeDefined();
    expect(createdUser?.fullName).toBe("Ola Nordmann");

    const credentialAccount = await db.query.accounts.findFirst({
      where: eq(accounts.userId, createdUser?.id ?? ""),
    });
    expect(credentialAccount?.password).toBeNull();

    const grantedRole = await db.query.userRoles.findFirst({
      where: eq(userRoles.userId, createdUser?.id ?? ""),
    });
    expect(grantedRole).toMatchObject({
      role: "team_manager",
      scopeType: "team",
      scopeId: result.team.id,
    });
  });

  test("requests password with 409 when email already exists and no password is provided", async () => {
    await auth.api.signUpEmail({
      body: {
        email: "existing@example.no",
        password: "SecretPassword123!",
        name: "Kari Hansen",
      },
    });

    let caughtError: unknown;
    try {
      await registerPublicTeam({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2026",
        teamName: "Leksvik IL",
        contactName: "Kari Hansen",
        contactEmail: "existing@example.no",
        auth: null,
        requestHeaders: new Headers(),
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(ProblemError);
    expect((caughtError as ProblemError).problem).toMatchObject({
      status: 409,
      type: "https://tournament.app/problems/registration/password-required",
      meta: { requires_password: true },
    });

    const createdTeams = await db.select().from(teams);
    expect(createdTeams).toHaveLength(0);
  });

  test("rejects wrong password with 401 for existing user without creating team", async () => {
    await auth.api.signUpEmail({
      body: {
        email: "existing@example.no",
        password: "SecretPassword123!",
        name: "Kari Hansen",
      },
    });

    await expect(
      registerPublicTeam({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2026",
        teamName: "Leksvik IL",
        contactName: "Kari Hansen",
        contactEmail: "existing@example.no",
        password: "WrongPassword999!",
        auth: null,
        requestHeaders: new Headers(),
      }),
    ).rejects.toMatchObject({
      problem: {
        status: 401,
        type: "https://tournament.app/problems/registration/invalid-credentials",
        meta: { requires_password: true },
      },
    });

    const createdTeams = await db.select().from(teams);
    expect(createdTeams).toHaveLength(0);
  });

  test("authenticates existing user with valid password and grants team_manager for the new team", async () => {
    const signUp = await auth.api.signUpEmail({
      body: {
        email: "existing@example.no",
        password: "SecretPassword123!",
        name: "Kari Hansen",
      },
    });

    const result = await registerPublicTeam({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
      teamName: "Leksvik IL",
      contactName: "Kari Hansen",
      contactEmail: "existing@example.no",
      password: "SecretPassword123!",
      auth: null,
      requestHeaders: new Headers(),
    });

    expect(result.account).toEqual({
      email: "existing@example.no",
      created: false,
      authenticated: true,
      has_custom_password: true,
    });

    const grantedRole = await db.query.userRoles.findFirst({
      where: eq(userRoles.userId, signUp.user.id),
    });
    expect(grantedRole).toMatchObject({
      role: "team_manager",
      scopeType: "team",
      scopeId: result.team.id,
    });
  });

  test("attaches team directly to an already authenticated user without requiring password", async () => {
    const signUp = await auth.api.signUpEmail({
      body: {
        email: "signedin@example.no",
        password: "SecretPassword123!",
        name: "Per Olsen",
      },
    });

    const authContext = {
      session: {
        id: "session-1",
        userId: signUp.user.id,
        expiresAt: new Date(Date.now() + 3600_000),
        token: "tok",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      user: {
        id: signUp.user.id,
        email: signUp.user.email,
        name: signUp.user.name,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        roles: [],
      },
    } as unknown as AuthContext;

    const result = await registerPublicTeam({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
      teamName: "Rissa BK",
      contactEmail: "signedin@example.no",
      auth: authContext,
      requestHeaders: new Headers(),
    });

    expect(result.account.created).toBe(false);
    expect(result.account.email).toBe("signedin@example.no");

    const grantedRole = await db.query.userRoles.findFirst({
      where: eq(userRoles.userId, signUp.user.id),
    });
    expect(grantedRole?.scopeId).toBe(result.team.id);
  });

  test("rejects duplicate team names before creating a user account", async () => {
    await registerPublicTeam({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
      teamName: "Vanvikan Oldboys",
      contactName: "Ola Nordmann",
      contactEmail: "first@example.no",
      auth: null,
      requestHeaders: new Headers(),
    });

    await expect(
      registerPublicTeam({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2026",
        teamName: "Vanvikan Oldboys",
        contactName: "Ny Bruker",
        contactEmail: "second@example.no",
        auth: null,
        requestHeaders: new Headers(),
      }),
    ).rejects.toMatchObject({
      problem: { status: 409 },
    });

    const orphanedUser = await db.query.users.findFirst({
      where: eq(users.email, "second@example.no"),
    });
    expect(orphanedUser).toBeUndefined();
  });

  test("rejects registration when edition is closed or locked", async () => {
    await db
      .update(editions)
      .set({ registrationClosesAt: new Date(Date.now() - 60_000) })
      .where(eq(editions.id, EDITION_ID));

    await expect(
      registerPublicTeam({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2026",
        teamName: "Late Team",
        contactName: "Sent Lag",
        contactEmail: "late@example.no",
        auth: null,
        requestHeaders: new Headers(),
      }),
    ).rejects.toMatchObject({
      problem: {
        status: 400,
        type: "https://tournament.app/problems/entry/registration-closed",
      },
    });

    const orphanedUser = await db.query.users.findFirst({
      where: eq(users.email, "late@example.no"),
    });
    expect(orphanedUser).toBeUndefined();
  });

  test("persists contact_name and exposes manager_name without leaking private contact info publicly", async () => {
    const result = await registerPublicTeam({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
      teamName: "Privatliv FK",
      contactName: "Hemmelig Lagleder",
      contactEmail: "private@example.no",
      contactPhone: "+47 912 34 567",
      notes: "Internt notat",
      auth: null,
      requestHeaders: new Headers(),
    });

    expect(result.team.contact_name).toBe("Hemmelig Lagleder");

    // Approve entry so it appears on public participant list
    await db
      .update(entries)
      .set({ status: "approved", approvedAt: new Date() })
      .where(eq(entries.id, result.entry.id));

    const publicInfo = await getPublicRegistrationInfo({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
    });

    const entry = publicInfo.entries.find(
      (item) => item.team_name === "Privatliv FK",
    );
    expect(entry).toMatchObject({
      team_name: "Privatliv FK",
      status: "approved",
      manager_name: "Hemmelig Lagleder",
      squad_count: 0,
    });
    const serialized = JSON.stringify(publicInfo.entries);
    expect(serialized).not.toContain("private@example.no");
    expect(serialized).not.toContain("+47 912 34 567");
    expect(serialized).not.toContain("Internt notat");
  });
});
