import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { components } from "@/lib/api/generated/openapi";
import { createProblem } from "@/lib/errors/problem";
import {
  assertCanBeWithdrawn,
  listWithdrawalMatches,
  withdrawEntry,
} from "@/modules/entries/withdrawal";
import { assertEditionAdminAccess } from "@/server/api/edition-access";
import { serializeEntry } from "@/server/api/entry-response";
import { createApiHandler } from "@/server/api/handler";
import type { AuthContext } from "@/server/auth";
import { db } from "@/server/db/client";
import { entries, teams } from "@/server/db/schema";
import {
  buildTeamWithdrawnMessage,
  getEntryNotificationEmails,
  sendTeamWithdrawnEmails,
} from "@/server/email/action-emails";

type RouteParams = {
  entryId: string;
};

type WithdrawalPreview = components["schemas"]["EntryWithdrawalPreview"];
type WithdrawalResult = components["schemas"]["EntryWithdrawalResult"];

const ADMIN_ONLY = {
  requireAuth: true,
  roles: ["competition_admin", "global_admin"],
} satisfies Parameters<typeof createApiHandler>[1];

const withdrawalSchema = z.object({
  matches: z
    .array(
      z.object({
        match_id: z.uuid(),
        action: z.enum(["delete_unplayed", "delete_played", "clear", "keep"]),
      }),
    )
    .max(200),
  notification: z
    .object({
      subject: z.string().trim().min(1).max(200),
      message: z.string().trim().min(1).max(5000),
    })
    .nullish(),
});

export const GET = createApiHandler<RouteParams>(async ({ params, auth }) => {
  const { entry, teamName } = await loadEntryForAdmin(params, auth);
  assertCanBeWithdrawn(entry);

  const matches = await listWithdrawalMatches(entry);
  const [recipients, notification] = await Promise.all([
    getEntryNotificationEmails(
      matches
        .map((match) => match.opponentEntryId)
        .filter((id): id is string => id !== null),
    ),
    buildTeamWithdrawnMessage({ editionId: entry.editionId, teamName }),
  ]);

  const preview: WithdrawalPreview = {
    entry_id: entry.id,
    team_name: teamName,
    matches: matches.map((match) => ({
      id: match.id,
      code: match.code,
      group_code: match.groupCode,
      venue_name: match.venueName,
      kickoff_at: match.kickoffAt?.toISOString() ?? null,
      status: match.status,
      home_name: match.homeName,
      away_name: match.awayName,
      home_score: match.homeScore,
      away_score: match.awayScore,
      event_count: match.eventCount,
      allowed_actions: match.allowedActions,
      opponent_name: match.opponentName,
      opponent_emails: recipients.get(match.opponentEntryId ?? "") ?? [],
    })),
    notification,
  };

  return NextResponse.json(preview, { status: 200 });
}, ADMIN_ONLY);

export const POST = createApiHandler<RouteParams>(
  async ({ request, params, auth }) => {
    const { entry, actorId } = await loadEntryForAdmin(params, auth);

    const parsed = withdrawalSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Kontroller kampene og teksten i meldingen.",
      });
    }

    const { matches, notification } = parsed.data;
    const withdrawal = await withdrawEntry({
      entryId: entry.id,
      actorId,
      decisions: matches.map((match) => ({
        matchId: match.match_id,
        action: match.action,
      })),
    });

    const emails = notification
      ? await sendTeamWithdrawnEmails({
          editionId: entry.editionId,
          withdrawnTeamId: entry.teamId,
          opponentEntryIds: withdrawal.affectedOpponentEntryIds,
          subject: notification.subject,
          message: notification.message,
        })
      : null;

    const result: WithdrawalResult = {
      entry: serializeEntry(withdrawal.entry),
      emails: emails && {
        sent: emails.sent,
        failed: emails.failed,
        skipped: emails.skipped,
      },
    };

    return NextResponse.json(result, { status: 200 });
  },
  ADMIN_ONLY,
);

async function loadEntryForAdmin(
  params: RouteParams,
  auth: AuthContext | null,
) {
  if (!auth) {
    throw createProblem({
      type: "https://httpstatuses.com/401",
      title: "Autentisering kreves",
      status: 401,
      detail: "Du må være innlogget for å trekke et lag.",
    });
  }

  const [row] = await db
    .select({ entry: entries, teamName: teams.name })
    .from(entries)
    .innerJoin(teams, eq(teams.id, entries.teamId))
    .where(eq(entries.id, params.entryId));

  if (!row) {
    throw createProblem({
      type: "https://httpstatuses.com/404",
      title: "Påmeldingen finnes ikke",
      status: 404,
      detail: "Påmeldingen ble ikke funnet.",
    });
  }

  await assertEditionAdminAccess(row.entry.editionId, auth);

  return { ...row, actorId: auth.user.id };
}
