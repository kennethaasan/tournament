import type { Entry } from "@/server/db/schema";

export function serializeEntry(entry: Entry) {
  const metadata = (entry.metadata ?? {}) as Record<string, unknown>;

  return {
    id: entry.id,
    team_id: entry.teamId,
    edition_id: entry.editionId,
    status: entry.status,
    notes: entry.notes ?? null,
    submitted_at: entry.submittedAt?.toISOString() ?? null,
    approved_at: entry.approvedAt?.toISOString() ?? null,
    rejected_at: entry.rejectedAt?.toISOString() ?? null,
    decision_reason:
      typeof metadata.decision_reason === "string"
        ? metadata.decision_reason
        : null,
  };
}
