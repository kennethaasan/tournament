import { and, eq, ne } from "drizzle-orm";
import { createProblem } from "@/lib/errors/problem";
import { db } from "@/server/db/client";
import { entries, users } from "@/server/db/schema";

export type EntryPayment = {
  isPaid: boolean;
  markedAt: Date | null;
  markedByName: string | null;
};

export async function markEntryPayment(input: {
  entryId: string;
  isPaid: boolean;
  actorId: string;
}): Promise<EntryPayment> {
  // Marking an entry the same way twice keeps the first time and person.
  await db
    .update(entries)
    .set({
      isPaid: input.isPaid,
      paymentMarkedAt: new Date(),
      paymentMarkedBy: input.actorId,
    })
    .where(
      and(eq(entries.id, input.entryId), ne(entries.isPaid, input.isPaid)),
    );

  const [payment] = await db
    .select({
      isPaid: entries.isPaid,
      markedAt: entries.paymentMarkedAt,
      markedByName: users.fullName,
      markedByEmail: users.email,
    })
    .from(entries)
    .leftJoin(users, eq(users.id, entries.paymentMarkedBy))
    .where(eq(entries.id, input.entryId));

  if (!payment) {
    throw createProblem({
      type: "https://tournament.app/problems/entry-not-found",
      title: "Påmeldingen ble ikke funnet",
      status: 404,
      detail: "Påmeldingen ble ikke funnet.",
    });
  }

  return {
    isPaid: payment.isPaid,
    markedAt: payment.markedAt,
    markedByName: payment.markedByName ?? payment.markedByEmail,
  };
}

export function serializeEntryPayment(payment: EntryPayment) {
  return {
    is_paid: payment.isPaid,
    marked_at: payment.markedAt?.toISOString() ?? null,
    marked_by_name: payment.markedByName,
  };
}
