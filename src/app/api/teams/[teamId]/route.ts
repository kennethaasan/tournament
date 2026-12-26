import { NextResponse } from "next/server";
import { createProblem } from "@/lib/errors/problem";
import { listTeamRoster, updateTeam } from "@/modules/teams/service";
import { assertTeamAccess } from "@/server/api/access";
import { createApiHandler } from "@/server/api/handler";
import {
  assertCanModifyTeamOrSquad,
  assertCanRenameTeam,
  getTeamEditPolicy,
  serializeEditPolicy,
} from "@/server/api/team-edit-policy";
import { notifyAdminsOfTeamManagerChange } from "@/server/notifications/team-manager-changes";

type RouteParams = {
  teamId: string;
};

export const GET = createApiHandler<RouteParams>(
  async ({ params, auth }) => {
    const teamId = Array.isArray(params.teamId)
      ? params.teamId[0]
      : params.teamId;
    await assertTeamAccess(teamId, auth);
    const [roster, policy] = await Promise.all([
      listTeamRoster(teamId),
      auth ? getTeamEditPolicy(teamId, auth) : Promise.resolve(null),
    ]);

    return NextResponse.json(
      {
        team: {
          id: roster.team.id,
          name: roster.team.name,
          slug: roster.team.slug,
          contact_name: roster.team.contactName,
          contact_email: roster.team.contactEmail,
          contact_phone: roster.team.contactPhone,
        },
        members: roster.members.map((member) => ({
          membership_id: member.membershipId,
          person: {
            id: member.person.id,
            full_name: formatPersonName(member.person),
            first_name: member.person.firstName,
            last_name: member.person.lastName,
            preferred_name: member.person.preferredName,
          },
          role: member.role,
          status: member.status,
          joined_at: member.joinedAt?.toISOString() ?? null,
          left_at: member.leftAt?.toISOString() ?? null,
        })),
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

type UpdateTeamBody = {
  name?: string;
  slug?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
};

export const PATCH = createApiHandler<RouteParams>(
  async ({ params, request, auth }) => {
    const teamId = Array.isArray(params.teamId)
      ? params.teamId[0]
      : params.teamId;
    await assertTeamAccess(teamId, auth);

    const policy = auth ? await getTeamEditPolicy(teamId, auth) : null;
    if (policy) {
      assertCanModifyTeamOrSquad(policy);
    }

    const body = (await request.json()) as UpdateTeamBody;
    const trimmedName =
      typeof body.name === "string" ? body.name.trim() : undefined;

    if (body.name !== undefined && !trimmedName) {
      throw createProblem({
        type: "https://tournament.app/problems/team/invalid-name",
        title: "Ugyldig lagnavn",
        status: 400,
        detail: "Lagnavnet kan ikke være tomt.",
      });
    }

    if (
      policy &&
      !policy.canRename &&
      (body.name !== undefined || body.slug !== undefined)
    ) {
      const existing = await listTeamRoster(teamId);
      const isChangingName =
        trimmedName !== undefined && trimmedName !== existing.team.name;
      const isChangingSlug =
        body.slug !== undefined &&
        (body.slug?.trim() ?? "") !== existing.team.slug;

      if (isChangingName || isChangingSlug) {
        assertCanRenameTeam(policy);
      }
    }

    const team = await updateTeam(teamId, {
      name: trimmedName,
      slug: body.slug,
      contactName: body.contact_name,
      contactEmail: body.contact_email,
      contactPhone: body.contact_phone,
    });

    if (auth) {
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId: team.id,
        action: "team_updated",
        summary: `Oppdaterte lagdetaljer for ${team.name}`,
        duringLockedTournament: policy?.isLockedForManager ?? false,
        details: {
          name: body.name ?? null,
          contact_name: body.contact_name ?? null,
          contact_email: body.contact_email ?? null,
          contact_phone: body.contact_phone ?? null,
        },
      });
    }

    return NextResponse.json(
      {
        id: team.id,
        name: team.name,
        slug: team.slug,
        contact_name: team.contactName,
        contact_email: team.contactEmail,
        contact_phone: team.contactPhone,
      },
      { status: 200 },
    );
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
