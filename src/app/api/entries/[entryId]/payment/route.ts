import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createProblem } from "@/lib/errors/problem";
import {
  markEntryPayment,
  serializeEntryPayment,
} from "@/modules/entries/payment";
import { assertEditionAdminAccess } from "@/server/api/edition-access";
import { createApiHandler } from "@/server/api/handler";
import { db } from "@/server/db/client";
import { entries } from "@/server/db/schema";

type RouteParams = {
  entryId: string;
};

const requestSchema = z.object({ is_paid: z.boolean() });

export const PUT = createApiHandler<RouteParams>(
  async ({ request, params, auth }) => {
    if (!auth) {
      throw createProblem({
        type: "https://httpstatuses.com/401",
        title: "Autentisering kreves",
        status: 401,
        detail: "Du må være innlogget for å endre betalingsstatus.",
      });
    }

    const entryId = Array.isArray(params.entryId)
      ? params.entryId[0]
      : params.entryId;

    const entry = await db.query.entries.findFirst({
      columns: { id: true, editionId: true },
      where: eq(entries.id, entryId),
    });

    if (!entry) {
      throw createProblem({
        type: "https://httpstatuses.com/404",
        title: "Påmeldingen finnes ikke",
        status: 404,
        detail: "Påmeldingen ble ikke funnet.",
      });
    }

    await assertEditionAdminAccess(entry.editionId, auth);

    const parsed = requestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Oppgi om laget har betalt (is_paid).",
      });
    }

    const payment = await markEntryPayment({
      entryId: entry.id,
      isPaid: parsed.data.is_paid,
      actorId: auth.user.id,
    });

    return NextResponse.json(serializeEntryPayment(payment), { status: 200 });
  },
  {
    requireAuth: true,
    roles: ["competition_admin", "global_admin"],
  },
);
