import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  removeSquadMember,
  updateSquadMember,
} from "@/modules/entries/service";
import { assertSquadAccess } from "@/server/api/access";
import { createApiHandler } from "@/server/api/handler";
import {
  assertCanModifyTeamOrSquad,
  getSquadEditPolicy,
} from "@/server/api/team-edit-policy";
import { db } from "@/server/db/client";
import { persons, squadMembers } from "@/server/db/schema";
import { notifyAdminsOfTeamManagerChange } from "@/server/notifications/team-manager-changes";

type RouteParams = {
  squadId: string;
  memberId: string;
};

type UpdateRequestBody = {
  jersey_number?: number | null;
  position?: string | null;
  availability?: "available" | "doubtful" | "injured" | "suspended";
  notes?: string | null;
};

export const PATCH = createApiHandler<RouteParams>(
  async ({ params, request, auth }) => {
    const squadId = Array.isArray(params.squadId)
      ? params.squadId[0]
      : params.squadId;
    const memberId = Array.isArray(params.memberId)
      ? params.memberId[0]
      : params.memberId;

    if (!squadId || !memberId) {
      return NextResponse.json(
        { title: "Missing parameters" },
        { status: 400 },
      );
    }

    await assertSquadAccess(squadId, auth);
    const policy = auth ? await getSquadEditPolicy(squadId, auth) : null;
    if (policy) {
      assertCanModifyTeamOrSquad(policy);
    }

    const payload = (await request.json()) as UpdateRequestBody;

    const member = await updateSquadMember(memberId, {
      jerseyNumber: payload.jersey_number,
      position: payload.position,
      availability: payload.availability,
      notes: payload.notes,
    });

    if (auth && policy) {
      const person = await db.query.persons.findFirst({
        columns: { firstName: true, lastName: true },
        where: eq(persons.id, member.personId),
      });
      const fullName = person
        ? `${person.firstName} ${person.lastName}`
        : member.personId;
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId: policy.teamId,
        editionId: policy.editionId,
        action: "squad_member_updated",
        summary: `Oppdaterte spiller i tropp: ${fullName}`,
        duringLockedTournament: policy.isLockedForManager,
        details: {
          squad_id: squadId,
          member_id: member.id,
          person_name: fullName,
          jersey_number: member.jerseyNumber,
          position: member.position,
          availability: member.availability,
        },
      });
    }

    return NextResponse.json(
      {
        id: member.id,
        squad_id: member.squadId,
        membership_id: member.membershipId,
        person_id: member.personId,
        jersey_number: member.jerseyNumber,
        position: member.position,
        availability: member.availability,
        notes: member.notes,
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
    const squadId = Array.isArray(params.squadId)
      ? params.squadId[0]
      : params.squadId;
    const memberId = Array.isArray(params.memberId)
      ? params.memberId[0]
      : params.memberId;

    if (!squadId || !memberId) {
      return NextResponse.json(
        { title: "Missing parameters" },
        { status: 400 },
      );
    }

    await assertSquadAccess(squadId, auth);
    const policy = auth ? await getSquadEditPolicy(squadId, auth) : null;
    if (policy) {
      assertCanModifyTeamOrSquad(policy);
    }

    const existingRows = await db
      .select({
        firstName: persons.firstName,
        lastName: persons.lastName,
      })
      .from(squadMembers)
      .innerJoin(persons, eq(squadMembers.personId, persons.id))
      .where(eq(squadMembers.id, memberId))
      .limit(1);

    await removeSquadMember(memberId);

    if (auth && policy) {
      const removed = existingRows[0];
      const fullName = removed
        ? `${removed.firstName} ${removed.lastName}`
        : memberId;
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId: policy.teamId,
        editionId: policy.editionId,
        action: "squad_member_removed",
        summary: `Fjernet spiller fra tropp: ${fullName}`,
        duringLockedTournament: policy.isLockedForManager,
        details: {
          squad_id: squadId,
          member_id: memberId,
          person_name: fullName,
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
