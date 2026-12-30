import { NextResponse } from "next/server";
import { z } from "zod";
import { createProblem } from "@/lib/errors/problem";
import {
  importSquadMembers,
  type SquadImportResult,
} from "@/modules/entries/squad-import";
import { assertSquadAccess } from "@/server/api/access";
import { createApiHandler } from "@/server/api/handler";
import {
  assertCanModifyTeamOrSquad,
  getSquadEditPolicy,
} from "@/server/api/team-edit-policy";
import { notifyAdminsOfTeamManagerChange } from "@/server/notifications/team-manager-changes";

type RouteParams = {
  squadId: string;
};

const MAX_PLAYERS = 200;
const nameSchema = z.string().trim().min(1).max(200);
const jerseyNumberSchema = z.number().int().min(0).max(999).nullish();

const requestSchema = z.object({
  players: z
    .array(
      z.union([
        z.object({
          member_id: z.uuid(),
          jersey_number: jerseyNumberSchema,
        }),
        z.object({
          membership_id: z.uuid(),
          jersey_number: jerseyNumberSchema,
        }),
        z.object({
          person: z.object({ first_name: nameSchema, last_name: nameSchema }),
          jersey_number: jerseyNumberSchema,
          allow_same_name: z.boolean().optional(),
        }),
      ]),
    )
    .max(MAX_PLAYERS),
  remove: z
    .array(
      z.object({
        member_id: z.uuid(),
        confirm_events: z.boolean().optional(),
      }),
    )
    .max(MAX_PLAYERS)
    .default([]),
});

export const POST = createApiHandler<RouteParams>(
  async ({ params, request, auth }) => {
    const squadId = Array.isArray(params.squadId)
      ? params.squadId[0]
      : params.squadId;
    await assertSquadAccess(squadId, auth);

    const parsed = requestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      throw createProblem({
        type: "https://tournament.app/problems/validation-error",
        title: "Ugyldig spillerliste",
        status: 400,
        detail:
          "Alle spillere må ha fornavn og etternavn, og draktnummer må være fra 0 til 999.",
      });
    }

    const policy = auth ? await getSquadEditPolicy(squadId, auth) : null;
    const result = await importSquadMembers({
      squadId,
      players: parsed.data.players.map((player) => {
        const { jersey_number: jerseyNumber } = player;
        if ("member_id" in player) {
          return { memberId: player.member_id, jerseyNumber };
        }
        if ("membership_id" in player) {
          return { membershipId: player.membership_id, jerseyNumber };
        }
        return {
          person: {
            firstName: player.person.first_name,
            lastName: player.person.last_name,
          },
          jerseyNumber,
          allowSameName: player.allow_same_name,
        };
      }),
      removals: parsed.data.remove.map((removal) => ({
        memberId: removal.member_id,
        confirmEvents: removal.confirm_events,
      })),
      assertCanModify: () => {
        if (policy) {
          assertCanModifyTeamOrSquad(policy);
        }
      },
    });

    if (auth && policy && hasChanges(result)) {
      await notifyAdminsOfTeamManagerChange({
        auth,
        teamId: policy.teamId,
        editionId: policy.editionId,
        action: "squad_list_imported",
        summary: summarize(result),
        duringLockedTournament: policy.isLockedForManager,
        details: { squad_id: squadId, ...result },
      });
    }

    return NextResponse.json(
      {
        added: result.added.length,
        updated: result.updated.length,
        removed: result.removed.length,
      },
      { status: 200 },
    );
  },
  {
    requireAuth: true,
    roles: ["team_manager", "competition_admin", "global_admin"],
  },
);

function hasChanges(result: SquadImportResult): boolean {
  return (
    result.added.length + result.updated.length + result.removed.length > 0
  );
}

function summarize(result: SquadImportResult): string {
  const parts = [
    ["Lagt til", result.added],
    ["Nytt draktnummer", result.updated],
    ["Fjernet", result.removed],
  ] as const;
  const changes = parts
    .filter(([, names]) => names.length > 0)
    .map(([label, names]) => `${label}: ${names.join(", ")}`);
  return `La inn spillerliste. ${changes.join(". ")}`;
}
