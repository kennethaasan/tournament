import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PUT as putEntrySquad } from "@/app/api/entries/[entryId]/squads/route";
import {
  DELETE as deleteSquadMember,
  PATCH as patchSquadMember,
} from "@/app/api/squads/[squadId]/members/[memberId]/route";
import {
  GET as getSquadMembers,
  POST as postSquadMember,
} from "@/app/api/squads/[squadId]/members/route";
import {
  DELETE as deleteTeamMember,
  PATCH as patchTeamMember,
} from "@/app/api/teams/[teamId]/members/[membershipId]/route";
import { POST as postTeamMember } from "@/app/api/teams/[teamId]/members/route";
import {
  GET as getTeam,
  PATCH as patchTeam,
} from "@/app/api/teams/[teamId]/route";
import type { AuthContext } from "@/server/auth";
import { getSession } from "@/server/auth";
import { db } from "@/server/db/client";
import {
  auditLogs,
  competitions,
  editionSettings,
  editions,
  entries,
  matches,
  notifications,
  persons,
  squadMembers,
  squads,
  stages,
  teamMemberships,
  teams,
  userRoles,
  users,
} from "@/server/db/schema";
import { sendTeamManagerChangeEmails } from "@/server/email/action-emails";
import {
  createCompetitionAdminContext,
  createTeamManagerContext,
  createTestCompetition,
  createTestEdition,
  createTestEditionSettings,
} from "@/test/factories";

vi.mock("@/server/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/auth")>();
  return {
    ...actual,
    getSession: vi.fn(),
  };
});

vi.mock("@/server/email/action-emails", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/server/email/action-emails")>();
  return {
    ...actual,
    sendTeamManagerChangeEmails: vi.fn().mockResolvedValue(null),
  };
});

const mockGetSession = vi.mocked(getSession);
const mockSendChangeEmails = vi.mocked(sendTeamManagerChangeEmails);

const COMPETITION_ID = "00000000-0000-0000-0000-000000008101";
const EDITION_ID = "00000000-0000-0000-0000-000000008102";
const STAGE_ID = "00000000-0000-0000-0000-000000008103";
const TEAM_ID = "00000000-0000-0000-0000-000000008104";
const ENTRY_ID = "00000000-0000-0000-0000-000000008105";
const SQUAD_ID = "00000000-0000-0000-0000-000000008106";
const PERSON_ID = "00000000-0000-0000-0000-000000008107";
const MEMBERSHIP_ID = "00000000-0000-0000-0000-000000008108";
const SQUAD_MEMBER_ID = "00000000-0000-0000-0000-000000008109";
const ADMIN_USER_ID = "00000000-0000-0000-0000-000000008110";
const MANAGER_USER_ID = "00000000-0000-0000-0000-000000008111";

beforeEach(async () => {
  vi.clearAllMocks();

  await db.delete(auditLogs);
  await db.delete(notifications);
  await db.delete(matches);
  await db.delete(stages);
  await db.delete(squadMembers);
  await db.delete(squads);
  await db.delete(entries);
  await db.delete(teamMemberships);
  await db.delete(persons);
  await db.delete(teams);
  await db.delete(editionSettings);
  await db.delete(editions);
  await db.delete(competitions);
  await db.delete(userRoles);
  await db.delete(users);

  await db.insert(users).values([
    {
      id: ADMIN_USER_ID,
      email: "admin@vanvikan.no",
      fullName: "Turneringsadmin",
    },
    {
      id: MANAGER_USER_ID,
      email: "lagleder@vanvikan.no",
      fullName: "Ola Lagleder",
    },
  ]);

  await db.insert(competitions).values(
    createTestCompetition({
      id: COMPETITION_ID,
      name: "Vanvikan Julecup",
      slug: "vanvikan-julecup",
    }),
  );

  await db.insert(editions).values(
    createTestEdition(COMPETITION_ID, {
      id: EDITION_ID,
      label: "Vanvikan Julecup 2026",
      slug: "2026",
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

  await db.insert(stages).values({
    id: STAGE_ID,
    editionId: EDITION_ID,
    name: "Gruppespill",
    stageType: "group",
    orderIndex: 1,
  });

  await db.insert(teams).values({
    id: TEAM_ID,
    name: "Vanvikan Oldboys",
    slug: "vanvikan-julecup-2026-vanvikan-oldboys",
  });

  await db.insert(entries).values({
    id: ENTRY_ID,
    editionId: EDITION_ID,
    teamId: TEAM_ID,
    status: "approved",
  });

  await db.insert(squads).values({
    id: SQUAD_ID,
    entryId: ENTRY_ID,
  });

  await db.insert(persons).values({
    id: PERSON_ID,
    firstName: "Per",
    lastName: "Hansen",
  });

  await db.insert(teamMemberships).values({
    id: MEMBERSHIP_ID,
    teamId: TEAM_ID,
    personId: PERSON_ID,
    role: "player",
    status: "active",
  });

  await db.insert(squadMembers).values({
    id: SQUAD_MEMBER_ID,
    squadId: SQUAD_ID,
    personId: PERSON_ID,
    membershipId: MEMBERSHIP_ID,
    jerseyNumber: 9,
    position: "Spiss",
  });

  await db.insert(userRoles).values({
    userId: ADMIN_USER_ID,
    role: "competition_admin",
    scopeType: "competition",
    scopeId: COMPETITION_ID,
    grantedBy: ADMIN_USER_ID,
  });
});

function buildManagerAuth(): AuthContext {
  const base = createTeamManagerContext(TEAM_ID) as unknown as AuthContext;
  return {
    ...base,
    user: {
      ...base.user,
      id: MANAGER_USER_ID,
      email: "lagleder@vanvikan.no",
      name: "Ola Lagleder",
    },
  };
}

function buildAdminAuth(): AuthContext {
  const base = createCompetitionAdminContext(
    COMPETITION_ID,
  ) as unknown as AuthContext;
  return {
    ...base,
    user: {
      ...base.user,
      id: ADMIN_USER_ID,
      email: "admin@vanvikan.no",
      name: "Turneringsadmin",
    },
  };
}

describe("team and squad lock policy + admin notifications", () => {
  test("blocks team_manager edits and removals once tournament matches are in progress, while allowing adding new players and notifying admins", async () => {
    await db.insert(matches).values({
      editionId: EDITION_ID,
      stageId: STAGE_ID,
      status: "in_progress",
      homeEntryId: ENTRY_ID,
    });

    mockGetSession.mockResolvedValue(buildManagerAuth());

    // GET policy exposes locked state for manager
    const squadGetRes = await getSquadMembers(
      new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members`),
      { params: Promise.resolve({ squadId: SQUAD_ID }) },
    );
    const squadGetBody = await squadGetRes.json();
    expect(squadGetRes.status).toBe(200);
    expect(squadGetBody.edit_policy).toMatchObject({
      is_admin: false,
      is_locked_for_manager: true,
      can_add: true,
      can_modify: false,
      can_rename: false,
    });

    const teamGetRes = await getTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    const teamGetBody = await teamGetRes.json();
    expect(teamGetBody.edit_policy.is_locked_for_manager).toBe(true);

    // Manager CANNOT edit existing squad member
    const patchSquadRes = await patchSquadMember(
      new NextRequest(
        `http://localhost/api/squads/${SQUAD_ID}/members/${SQUAD_MEMBER_ID}`,
        {
          method: "PATCH",
          body: JSON.stringify({ jersey_number: 10 }),
        },
      ),
      {
        params: Promise.resolve({
          squadId: SQUAD_ID,
          memberId: SQUAD_MEMBER_ID,
        }),
      },
    );
    expect(patchSquadRes.status).toBe(403);

    // Manager CANNOT remove existing squad member
    const deleteSquadRes = await deleteSquadMember(
      new NextRequest(
        `http://localhost/api/squads/${SQUAD_ID}/members/${SQUAD_MEMBER_ID}`,
        { method: "DELETE" },
      ),
      {
        params: Promise.resolve({
          squadId: SQUAD_ID,
          memberId: SQUAD_MEMBER_ID,
        }),
      },
    );
    expect(deleteSquadRes.status).toBe(403);

    // Manager CANNOT overwrite an already-present squad member via POST
    const overwriteSquadRes = await postSquadMember(
      new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members`, {
        method: "POST",
        body: JSON.stringify({
          membership_id: MEMBERSHIP_ID,
          jersey_number: 99,
        }),
      }),
      { params: Promise.resolve({ squadId: SQUAD_ID }) },
    );
    expect(overwriteSquadRes.status).toBe(403);

    // Manager CANNOT edit team details, edit roster member, or remove roster member
    const patchTeamRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Nytt Navn" }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(patchTeamRes.status).toBe(403);

    const patchRosterRes = await patchTeamMember(
      new NextRequest(
        `http://localhost/api/teams/${TEAM_ID}/members/${MEMBERSHIP_ID}`,
        {
          method: "PATCH",
          body: JSON.stringify({ first_name: "Endret" }),
        },
      ),
      {
        params: Promise.resolve({
          teamId: TEAM_ID,
          membershipId: MEMBERSHIP_ID,
        }),
      },
    );
    expect(patchRosterRes.status).toBe(403);

    const deleteRosterRes = await deleteTeamMember(
      new NextRequest(
        `http://localhost/api/teams/${TEAM_ID}/members/${MEMBERSHIP_ID}`,
        { method: "DELETE" },
      ),
      {
        params: Promise.resolve({
          teamId: TEAM_ID,
          membershipId: MEMBERSHIP_ID,
        }),
      },
    );
    expect(deleteRosterRes.status).toBe(403);

    // Manager CANNOT unlock/lock the squad
    const unlockRes = await putEntrySquad(
      new NextRequest(`http://localhost/api/entries/${ENTRY_ID}/squads`, {
        method: "PUT",
        body: JSON.stringify({ lock: false }),
      }),
      { params: Promise.resolve({ entryId: ENTRY_ID }) },
    );
    expect(unlockRes.status).toBe(403);

    // Manager CAN still add a brand-new player to the squad
    const addNewRes = await postSquadMember(
      new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members`, {
        method: "POST",
        body: JSON.stringify({
          team_id: TEAM_ID,
          person: { first_name: "Ny", last_name: "Spiller" },
          jersey_number: 15,
        }),
      }),
      { params: Promise.resolve({ squadId: SQUAD_ID }) },
    );
    expect(addNewRes.status).toBe(201);

    // Tournament admin received in-app notification, audit log, and email
    const adminNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, ADMIN_USER_ID));
    expect(adminNotifications).toHaveLength(1);
    expect(adminNotifications[0]?.payload).toMatchObject({
      kind: "team_manager_change",
      action: "squad_member_added",
      team_id: TEAM_ID,
      edition_id: EDITION_ID,
      during_locked_tournament: true,
      actor_email: "lagleder@vanvikan.no",
    });

    const logs = await db.select().from(auditLogs);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe("created");

    expect(mockSendChangeEmails).toHaveBeenCalledTimes(1);
    expect(mockSendChangeEmails).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId: TEAM_ID,
        editionId: EDITION_ID,
        duringLockedTournament: true,
      }),
    );
  });

  test("allows competition_admin full control even when tournament is in progress and squad is locked, without self-notifying", async () => {
    await db.insert(matches).values({
      editionId: EDITION_ID,
      stageId: STAGE_ID,
      status: "in_progress",
      homeEntryId: ENTRY_ID,
    });

    mockGetSession.mockResolvedValue(buildAdminAuth());

    // Admin can lock the squad
    const lockRes = await putEntrySquad(
      new NextRequest(`http://localhost/api/entries/${ENTRY_ID}/squads`, {
        method: "PUT",
        body: JSON.stringify({ lock: true }),
      }),
      { params: Promise.resolve({ entryId: ENTRY_ID }) },
    );
    expect(lockRes.status).toBe(200);
    const lockBody = await lockRes.json();
    expect(lockBody.locked_at).toBeTruthy();

    // Admin can still update squad member
    const patchRes = await patchSquadMember(
      new NextRequest(
        `http://localhost/api/squads/${SQUAD_ID}/members/${SQUAD_MEMBER_ID}`,
        {
          method: "PATCH",
          body: JSON.stringify({ jersey_number: 7 }),
        },
      ),
      {
        params: Promise.resolve({
          squadId: SQUAD_ID,
          memberId: SQUAD_MEMBER_ID,
        }),
      },
    );
    expect(patchRes.status).toBe(200);

    // No external-change notification should be sent for admin's own change
    const adminNotifications = await db.select().from(notifications);
    expect(adminNotifications).toHaveLength(0);
    expect(mockSendChangeEmails).not.toHaveBeenCalled();
  });

  test("notifies tournament admins when team_manager adds a roster member before tournament starts", async () => {
    mockGetSession.mockResolvedValue(buildManagerAuth());

    const res = await postTeamMember(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}/members`, {
        method: "POST",
        body: JSON.stringify({
          first_name: "Kari",
          last_name: "Solberg",
          role: "player",
        }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(res.status).toBe(201);

    const adminNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, ADMIN_USER_ID));
    expect(adminNotifications).toHaveLength(1);
    expect(adminNotifications[0]?.payload).toMatchObject({
      kind: "team_manager_change",
      action: "roster_member_added",
      during_locked_tournament: false,
    });
    expect(mockSendChangeEmails).toHaveBeenCalledWith(
      expect.objectContaining({
        duringLockedTournament: false,
      }),
    );
  });

  test("allows team_manager to rename team before registration deadline expires and exposes deadline in policy", async () => {
    mockGetSession.mockResolvedValue(buildManagerAuth());

    const teamGetRes = await getTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    const teamGetBody = await teamGetRes.json();
    expect(teamGetRes.status).toBe(200);
    expect(teamGetBody.edit_policy).toMatchObject({
      is_admin: false,
      can_modify: true,
      can_rename: true,
      rename_reason: null,
    });
    expect(teamGetBody.edit_policy.rename_deadline_at).toBeTruthy();

    // Empty name is rejected with 400
    const emptyNameRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "   " }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(emptyNameRes.status).toBe(400);

    // Valid rename before deadline succeeds
    const renameRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Vanvikan Oldboys 2026" }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(renameRes.status).toBe(200);
    const renamedBody = await renameRes.json();
    expect(renamedBody.name).toBe("Vanvikan Oldboys 2026");

    const adminNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, ADMIN_USER_ID));
    expect(adminNotifications).toHaveLength(1);
    expect(adminNotifications[0]?.payload).toMatchObject({
      action: "team_updated",
      during_locked_tournament: false,
    });
  });

  test("blocks team_manager from renaming team after registration deadline expires, while still allowing player edits, contact updates, and admin renames", async () => {
    // Registration deadline passed & entries_locked_at set, with future match kickoff
    const expiredDeadline = new Date(Date.now() - 3600_000);
    await db
      .update(editions)
      .set({ registrationClosesAt: expiredDeadline })
      .where(eq(editions.id, EDITION_ID));

    await db
      .update(editionSettings)
      .set({
        registrationRequirements: {
          entries_locked_at: new Date(Date.now() - 1800_000).toISOString(),
        },
      })
      .where(eq(editionSettings.editionId, EDITION_ID));

    await db.insert(matches).values({
      editionId: EDITION_ID,
      stageId: STAGE_ID,
      status: "scheduled",
      kickoffAt: new Date(Date.now() + 3600_000 * 48),
      homeEntryId: ENTRY_ID,
    });

    mockGetSession.mockResolvedValue(buildManagerAuth());

    // Policy shows can_modify=true, can_rename=false with Norwegian reason
    const teamGetRes = await getTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    const teamGetBody = await teamGetRes.json();
    expect(teamGetRes.status).toBe(200);
    expect(teamGetBody.edit_policy).toMatchObject({
      is_admin: false,
      is_locked_for_manager: false,
      can_modify: true,
      can_rename: false,
      rename_reason:
        "Påmeldingsfristen har utløpt. Lagnavnet kan kun endres av turneringsadministrator.",
    });

    const squadGetRes = await getSquadMembers(
      new NextRequest(`http://localhost/api/squads/${SQUAD_ID}/members`),
      { params: Promise.resolve({ squadId: SQUAD_ID }) },
    );
    const squadGetBody = await squadGetRes.json();
    expect(squadGetBody.edit_policy.can_rename).toBe(false);

    // Manager CANNOT rename the team after registration deadline
    const renameTeamRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Vanvikan Oldboys 2026" }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(renameTeamRes.status).toBe(403);

    // Manager CAN still update contact details without changing the name
    const contactUpdateRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ contact_phone: "+47 900 00 000" }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(contactUpdateRes.status).toBe(200);

    // Manager CAN still edit players in squad before tournament starts
    const patchSquadRes = await patchSquadMember(
      new NextRequest(
        `http://localhost/api/squads/${SQUAD_ID}/members/${SQUAD_MEMBER_ID}`,
        {
          method: "PATCH",
          body: JSON.stringify({ jersey_number: 11 }),
        },
      ),
      {
        params: Promise.resolve({
          squadId: SQUAD_ID,
          memberId: SQUAD_MEMBER_ID,
        }),
      },
    );
    expect(patchSquadRes.status).toBe(200);

    // Admins are still notified of allowed manager changes
    const adminNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, ADMIN_USER_ID));
    expect(adminNotifications).toHaveLength(2);
    expect(adminNotifications[0]?.payload).toMatchObject({
      during_locked_tournament: false,
    });

    // Competition admin CAN still rename the team after the registration deadline
    mockGetSession.mockResolvedValue(buildAdminAuth());
    const adminRenameRes = await patchTeam(
      new NextRequest(`http://localhost/api/teams/${TEAM_ID}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Vanvikan Oldboys (Admin)" }),
      }),
      { params: Promise.resolve({ teamId: TEAM_ID }) },
    );
    expect(adminRenameRes.status).toBe(200);
    const adminRenamedBody = await adminRenameRes.json();
    expect(adminRenamedBody.name).toBe("Vanvikan Oldboys (Admin)");
  });

  test("locks team_manager edits once configured tournament starts_at has passed", async () => {
    await db
      .update(editionSettings)
      .set({
        registrationRequirements: {
          entries_locked_at: null,
          tournament_starts_at: new Date(Date.now() - 60_000).toISOString(),
        },
      })
      .where(eq(editionSettings.editionId, EDITION_ID));

    mockGetSession.mockResolvedValue(buildManagerAuth());

    const patchSquadRes = await patchSquadMember(
      new NextRequest(
        `http://localhost/api/squads/${SQUAD_ID}/members/${SQUAD_MEMBER_ID}`,
        {
          method: "PATCH",
          body: JSON.stringify({ jersey_number: 12 }),
        },
      ),
      {
        params: Promise.resolve({
          squadId: SQUAD_ID,
          memberId: SQUAD_MEMBER_ID,
        }),
      },
    );
    expect(patchSquadRes.status).toBe(403);
  });
});
