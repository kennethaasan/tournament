import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { removeTeamMember, updateTeamMember } from "@/modules/teams/service";
import { assertTeamAccess } from "@/server/api/access";
import { createApiHandler } from "@/server/api/handler";
import {
  assertCanModifyTeamOrSquad,
  getTeamEditPolicy,
} from "@/server/api/team-edit-policy";
import { db } from "@/server/db/client";
import { persons, teamMemberships } from "@/server/db/schema";
import { notifyAdminsOfTeamManagerChange } from "@/server/notifications/team-manager-changes";

type RouteParams = {
  teamId: string;
  membershipId: string;
};

type UpdateRequestBody = {
  first_name?: string;
  last_name?: string;
  preferred_name?: string | null;
  country?: string | null;
  role?: "player" | "coach" | "manager" | "staff";
};

export const PATCH = createApiHandler<RouteParams>(
  async ({ params, request, auth }) => {
    const teamId = Array.isArray(params.teamId)
      ? params.teamId[0]
      : params.teamId;
    const membershipId = Array.isArray(params.membershipId)
      ? params.membershipId[0]
      : params.membershipId;

    await assertTeamAccess(teamId, auth);
    const policy = auth ? await getTeamEditPolicy(teamId, auth) : null;
    if (policy) {
      assertCanModifyTeamOrSquad(policy);
    }

    const payload = (await request.json()) as UpdateRequestBody;

    const member = await updateTeamMember({
      teamId,
      membershipId,
      updates: {
        firstName: payload.first_name,
        lastName: payload.last_name,
        preferredName: payload.preferred_name,
        country: payload.country,
        role: payload.role,
      },
    });

    const fullName = formatPersonName(member.person);
    if (auth) {
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId,
        action: "roster_member_updated",
        summary: `Oppdaterte spiller i stall: ${fullName} (${member.role})`,
        duringLockedTournament: policy?.isLockedForManager ?? false,
        details: {
          membership_id: member.membershipId,
          person_name: fullName,
          role: member.role,
        },
      });
    }

    return NextResponse.json(
      {
        membership_id: member.membershipId,
        person: {
          id: member.person.id,
          full_name: fullName,
          first_name: member.person.firstName,
          last_name: member.person.lastName,
          preferred_name: member.person.preferredName,
        },
        role: member.role,
        status: member.status,
        joined_at: member.joinedAt?.toISOString() ?? null,
        left_at: member.leftAt?.toISOString() ?? null,
      },
      { status: 200 },
    );
  },
  {
    requireAuth: true,
    roles: ["team_manager", "competition_admin", "global_admin"],
  },
);

export const DELETE = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    const teamId = Array.isArray(params.teamId)
      ? params.teamId[0]
      : params.teamId;
    const membershipId = Array.isArray(params.membershipId)
      ? params.membershipId[0]
      : params.membershipId;

    await assertTeamAccess(teamId, auth);
    const policy = auth ? await getTeamEditPolicy(teamId, auth) : null;
    if (policy) {
      assertCanModifyTeamOrSquad(policy);
    }

    const existingRows = await db
      .select({
        firstName: persons.firstName,
        lastName: persons.lastName,
        preferredName: persons.preferredName,
      })
      .from(teamMemberships)
      .innerJoin(persons, eq(teamMemberships.personId, persons.id))
      .where(
        and(
          eq(teamMemberships.id, membershipId),
          eq(teamMemberships.teamId, teamId),
        ),
      )
      .limit(1);

    await removeTeamMember({
      teamId,
      membershipId,
    });

    if (auth) {
      const removedPerson = existingRows[0];
      const removedName = removedPerson
        ? formatPersonName(removedPerson)
        : membershipId;
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId,
        action: "roster_member_removed",
        summary: `Fjernet spiller fra stall: ${removedName}`,
        duringLockedTournament: policy?.isLockedForManager ?? false,
        details: {
          membership_id: membershipId,
          person_name: removedName,
        },
      });
    }

    return new NextResponse(null, { status: 204 });
  },
  {
    requireAuth: true,
    roles: ["team_manager", "competition_admin", "global_admin"],
  },
);

function formatPersonName(person: {
  firstName: string;
  lastName: string;
  preferredName: string | null;
}) {
  const first = person.preferredName?.trim() || person.firstName.trim();
  const last = person.lastName.trim();
  return [first, last].filter(Boolean).join(" ");
}
