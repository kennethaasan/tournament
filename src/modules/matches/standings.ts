export type StandingMatch = {
  homeEntryId: string | null;
  awayEntryId: string | null;
  status: string;
  homeScore: number;
  awayScore: number;
};

export type StandingEntry = {
  id: string;
  name: string;
};

export type Standing = {
  entryId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  fairPlayScore: number | null;
};

const STANDING_STATUSES = new Set(["finalized", "disputed"]);

/**
 * Builds a table for the given entries. Entries that cannot be separated by
 * the rules are listed alphabetically; use `findUnresolvedTies` to detect them.
 */
export function buildStandings(
  matches: StandingMatch[],
  entries: Iterable<StandingEntry>,
): Standing[] {
  const names = new Map<string, string>();
  for (const entry of entries) {
    names.set(entry.id, entry.name);
  }

  return rankInTiers(matches, names.keys())
    .flatMap((tier) =>
      [...tier].sort((left, right) =>
        (names.get(left.entryId) ?? left.entryId).localeCompare(
          names.get(right.entryId) ?? right.entryId,
          "nb",
        ),
      ),
    )
    .map((standing, index) => ({ ...standing, position: index + 1 }));
}

/**
 * Entries that are still level after points, goal difference, goals scored and
 * head-to-head. The rules settle these by drawing lots, so the order between
 * them in the table is arbitrary.
 */
export function findUnresolvedTies(
  matches: StandingMatch[],
  entries: Iterable<StandingEntry>,
): string[][] {
  const ids = Array.from(entries, (entry) => entry.id);

  return rankInTiers(matches, ids)
    .filter((tier) => tier.length > 1)
    .map((tier) => tier.map((standing) => standing.entryId));
}

function rankInTiers(
  matches: StandingMatch[],
  entryIds: Iterable<string>,
): Standing[][] {
  const overallTiers = splitIntoTiers(
    collectStats(matches, entryIds),
    compareRecord,
  );

  return overallTiers.flatMap((tier) => {
    if (tier.length === 1) {
      return [tier];
    }

    const headToHead = new Map(
      collectStats(
        matches,
        tier.map((standing) => standing.entryId),
      ).map((standing) => [standing.entryId, standing]),
    );

    return splitIntoTiers(tier, (left, right) => {
      const leftRecord = headToHead.get(left.entryId);
      const rightRecord = headToHead.get(right.entryId);
      const difference =
        leftRecord && rightRecord ? compareRecord(leftRecord, rightRecord) : 0;

      return (
        difference || (left.fairPlayScore ?? 0) - (right.fairPlayScore ?? 0)
      );
    });
  });
}

function compareRecord(left: Standing, right: Standing): number {
  return (
    right.points - left.points ||
    right.goalDifference - left.goalDifference ||
    right.goalsFor - left.goalsFor
  );
}

function splitIntoTiers(
  standings: Standing[],
  compare: (left: Standing, right: Standing) => number,
): Standing[][] {
  const tiers: Standing[][] = [];

  for (const standing of [...standings].sort(compare)) {
    const currentTier = tiers.at(-1);
    const reference = currentTier?.[0];
    if (currentTier && reference && compare(reference, standing) === 0) {
      currentTier.push(standing);
    } else {
      tiers.push([standing]);
    }
  }

  return tiers;
}

function collectStats(
  matches: StandingMatch[],
  entryIds: Iterable<string>,
): Standing[] {
  const stats = new Map<string, Standing>();

  for (const entryId of entryIds) {
    stats.set(entryId, {
      entryId,
      position: 0,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      fairPlayScore: 0,
    });
  }

  for (const match of matches) {
    if (
      !match.homeEntryId ||
      !match.awayEntryId ||
      !STANDING_STATUSES.has(match.status)
    ) {
      continue;
    }

    const home = stats.get(match.homeEntryId);
    const away = stats.get(match.awayEntryId);
    if (!home || !away) {
      continue;
    }

    addResult(home, match.homeScore, match.awayScore);
    addResult(away, match.awayScore, match.homeScore);
  }

  return Array.from(stats.values());
}

function addResult(row: Standing, scored: number, conceded: number) {
  row.played += 1;
  row.goalsFor += scored;
  row.goalsAgainst += conceded;
  row.goalDifference = row.goalsFor - row.goalsAgainst;

  if (scored > conceded) {
    row.won += 1;
    row.points += 3;
  } else if (scored < conceded) {
    row.lost += 1;
  } else {
    row.drawn += 1;
    row.points += 1;
  }
}
