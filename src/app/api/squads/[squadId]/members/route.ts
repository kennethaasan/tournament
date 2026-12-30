import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { createProblem } from "@/lib/errors/problem";
import {
  addSquadMember,
  createAndAddSquadMember,
  listSquadMembers,
} from "@/modules/entries/service";
import { countSquadMemberEvents } from "@/modules/entries/squad-import";
import { assertSquadAccess } from "@/server/api/access";
import { createApiHandler } from "@/server/api/handler";
import {
  getSquadEditPolicy,
  serializeEditPolicy,
} from "@/server/api/team-edit-policy";
import { db } from "@/server/db/client";
import { type SquadMember, squadMembers } from "@/server/db/schema";
import { notifyAdminsOfTeamManagerChange } from "@/server/notifications/team-manager-changes";

type RouteParams = {
  squadId: string;
};

type RequestBody = {
  membership_id?: string;
  team_id?: string;
  person?: {
    first_name: string;
    last_name: string;
    preferred_name?: string | null;
    birth_date?: string | null;
    country?: string | null;
  };
  jersey_number?: number | null;
  position?: string | null;
  availability?: "available" | "doubtful" | "injured" | "suspended";
  notes?: string | null;
};

export const GET = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    const squadId = Array.isArray(params.squadId)
      ? params.squadId[0]
      : params.squadId;
    await assertSquadAccess(squadId, auth);

    const [rows, policy] = await Promise.all([
      listSquadMembers(squadId),
      auth ? getSquadEditPolicy(squadId, auth) : Promise.resolve(null),
    ]);
    const eventCounts = await countSquadMemberEvents(rows.map((row) => row.id));

    return NextResponse.json(
      {
        members: rows.map((row) => ({
          id: row.id,
          squad_id: row.squadId,
          membership_id: row.membershipId ?? null,
          person_id: row.personId,
          jersey_number: row.jerseyNumber ?? null,
          position: row.position ?? null,
          availability: row.availability,
          notes: row.notes ?? null,
          event_count: eventCounts.get(row.id) ?? 0,
          person: {
            id: row.person.id,
            first_name: row.person.firstName,
            last_name: row.person.lastName,
            full_name: `${row.person.firstName} ${row.person.lastName}`,
            preferred_name: row.person.preferredName,
          },
        })),
        locked_at: policy?.lockedAt?.toISOString() ?? null,
        edit_policy: policy ? serializeEditPolicy(policy) : undefined,
      },
      { status: 200 },
    );
  },
  {
    requireAuth: true,
    roles: ["team_manager", "competition_admin", "global_admin"],
  },
);

export const POST = createApiHandler<RouteParams>(
  async ({ params, request, auth }) => {
    const squadId = Array.isArray(params.squadId)
      ? params.squadId[0]
      : params.squadId;
    await assertSquadAccess(squadId, auth);
    const policy = auth ? await getSquadEditPolicy(squadId, auth) : null;
    const payload = (await request.json()) as RequestBody;

    let member: SquadMember;

    if (payload.person) {
      if (!payload.team_id) {
        return NextResponse.json(
          { title: "Team ID is required when creating a new person" },
          { status: 400 },
        );
      }
      member = await createAndAddSquadMember({
        squadId,
        teamId: payload.team_id,
        person: {
          firstName: payload.person.first_name,
          lastName: payload.person.last_name,
          preferredName: payload.person.preferred_name,
          birthDate: payload.person.birth_date,
          country: payload.person.country,
        },
        jerseyNumber: payload.jersey_number,
        position: payload.position,
      });
    } else {
      if (!payload.membership_id) {
        return NextResponse.json(
          { title: "Membership ID is required" },
          { status: 400 },
        );
      }

      if (policy && !policy.canModify) {
        const existingSquadMember = await db.query.squadMembers.findFirst({
          columns: { id: true },
          where: and(
            eq(squadMembers.squadId, squadId),
            eq(squadMembers.membershipId, payload.membership_id),
          ),
        });
        if (existingSquadMember) {
          throw createProblem({
            type: "https://tournament.app/problems/roster/modification-locked",
            title: "Endringer er låst",
            status: 403,
            detail:
              "Spilleren er allerede i troppen og kan ikke endres av lagleder mens turneringen er i gang.",
          });
        }
      }

      member = await addSquadMember({
        squadId,
        membershipId: payload.membership_id,
        jerseyNumber: payload.jersey_number ?? null,
        position: payload.position,
        availability: payload.availability,
        notes: payload.notes,
      });
    }

    // Find the member we just added/updated to get person details
    const updatedMember = (await listSquadMembers(squadId)).find(
      (m) => m.id === member.id,
    );

    if (!updatedMember) {
      return NextResponse.json(
        { title: "Failed to fetch updated member" },
        { status: 500 },
      );
    }

    if (auth && policy) {
      const fullName = `${updatedMember.person.firstName} ${updatedMember.person.lastName}`;
      const jerseySuffix =
        updatedMember.jerseyNumber !== null
          ? ` (drakt #${updatedMember.jerseyNumber})`
          : "";
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId: policy.teamId,
        editionId: policy.editionId,
        action: "squad_member_added",
        summary: `La til spiller i tropp: ${fullName}${jerseySuffix}`,
        duringLockedTournament: policy.isLockedForManager,
        details: {
          squad_id: squadId,
          member_id: updatedMember.id,
          person_name: fullName,
          jersey_number: updatedMember.jerseyNumber,
          position: updatedMember.position,
        },
      });
    }

    return NextResponse.json(
      {
        id: updatedMember.id,
        squad_id: updatedMember.squadId,
        membership_id: updatedMember.membershipId,
        person_id: updatedMember.personId,
        jersey_number: updatedMember.jerseyNumber,
        position: updatedMember.position,
        availability: updatedMember.availability,
        person: {
          id: updatedMember.person.id,
          first_name: updatedMember.person.firstName,
          last_name: updatedMember.person.lastName,
          full_name: `${updatedMember.person.firstName} ${updatedMember.person.lastName}`,
          preferred_name: updatedMember.person.preferredName,
        },
      },
      { status: 201 },
    );
  },
  {
    requireAuth: true,
    roles: ["team_manager", "competition_admin", "global_admin"],
  },
);
