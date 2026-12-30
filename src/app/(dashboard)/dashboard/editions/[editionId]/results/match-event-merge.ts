import type { MatchEventDraft, MatchEventInput } from "./results-types";

/** Stored events in the form the API compares them with. */
export function toEventInputs(events: MatchEventDraft[]): MatchEventInput[] {
  return events.map((event) => ({
    team_side: event.teamSide,
    event_type: event.eventType,
    minute: Number(event.minute) || 0,
    stoppage_time: event.stoppageTime ? Number(event.stoppageTime) : null,
    squad_member_id: event.squadMemberId,
  }));
}

/**
 * Applies the changes made in this form to the events that were stored on
 * another device in the meantime, so that neither side is lost.
 *
 * Returns null when the stored events have not changed.
 */
export function mergeEventRows(input: {
  /** The stored events this form started from. */
  baseline: MatchEventDraft[];
  stored: MatchEventDraft[];
  rows: MatchEventDraft[];
  getPlayerKey: (row: MatchEventDraft) => string;
}): MatchEventDraft[] | null {
  const toKey = (row: MatchEventDraft) =>
    [
      row.teamSide,
      row.eventType,
      Number(row.minute) || 0,
      row.stoppageTime.trim(),
      input.getPlayerKey(row),
    ].join("|");

  const addedElsewhere = subtract(input.stored, input.baseline, toKey);
  const removedElsewhere = subtract(input.baseline, input.stored, toKey);
  if (addedElsewhere.length === 0 && removedElsewhere.length === 0) {
    return null;
  }

  const addedHere = subtract(input.rows, input.baseline, toKey);
  const removedHere = subtract(input.baseline, input.rows, toKey);
  return [...subtract(input.stored, removedHere, toKey), ...addedHere];
}

/** The rows that are left when each row in `removed` takes away one equal row. */
function subtract(
  rows: MatchEventDraft[],
  removed: MatchEventDraft[],
  toKey: (row: MatchEventDraft) => string,
): MatchEventDraft[] {
  const remaining = new Map<string, number>();
  for (const row of removed) {
    const key = toKey(row);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  return rows.filter((row) => {
    const key = toKey(row);
    const count = remaining.get(key) ?? 0;
    if (count === 0) {
      return true;
    }
    remaining.set(key, count - 1);
    return false;
  });
}
