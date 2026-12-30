import { describe, expect, test } from "vitest";
import type {
  ScoreboardGroupTable,
  ScoreboardMatch,
} from "@/modules/public/scoreboard-types";
import {
  groupIntoRounds,
  planScreen,
  roundsAroundNow,
  shortMatchLabel,
  winningSide,
} from "@/ui/components/scoreboard/julemodus/julemodus-plan";

const FIRST_KICKOFF = Date.parse("2026-12-30T09:00:00Z");

function createMatch(
  slot: number,
  status: ScoreboardMatch["status"],
  overrides: Partial<ScoreboardMatch> = {},
): ScoreboardMatch {
  return {
    id: `match-${slot}`,
    status,
    kickoffAt: new Date(FIRST_KICKOFF + slot * 15 * 60_000),
    groupCode: "A",
    home: { entryId: "home", name: "Nissefoss", score: 0 },
    away: { entryId: "away", name: "Glitterdal", score: 0 },
    ...overrides,
  };
}

function createMatches(
  count: number,
  status: ScoreboardMatch["status"],
  from = 0,
) {
  return Array.from({ length: count }, (_, i) => createMatch(from + i, status));
}

function createRound(
  code: string,
  count: number,
  status: ScoreboardMatch["status"] = "scheduled",
) {
  return Array.from({ length: count }, (_, i) =>
    createMatch(100 + i, status, {
      id: `${code}-${i}`,
      code: count > 1 ? `${code} ${i + 1}` : code,
      groupCode: null,
    }),
  );
}

const tables: ScoreboardGroupTable[] = [
  { groupId: "a", groupCode: "A", groupName: null, standings: [] },
];
const ids = (matches: ScoreboardMatch[]) => matches.map((match) => match.id);

describe("planScreen", () => {
  test("puts matches being played on the big cards", () => {
    const plan = planScreen(
      [
        ...createMatches(2, "finalized"),
        ...createMatches(2, "in_progress", 2),
        ...createMatches(2, "scheduled", 4),
      ],
      tables,
    );

    expect(plan).toMatchObject({ phase: "groups", heroKind: "live" });
    expect(ids(plan.heroes)).toEqual(["match-2", "match-3"]);
    expect(ids(plan.upcoming)).toEqual(["match-4", "match-5"]);
    expect(ids(plan.results)).toEqual(["match-1", "match-0"]);
  });

  test("shows the next kickoff between matches, but not twice", () => {
    const plan = planScreen(createMatches(3, "scheduled"), tables);

    expect(plan.heroKind).toBe("next");
    expect(ids(plan.heroes)).toEqual(["match-0"]);
    expect(ids(plan.upcoming)).toEqual(["match-1", "match-2"]);
  });

  test("ends with the last result", () => {
    const plan = planScreen(createMatches(3, "finalized"), []);

    expect(plan.heroKind).toBe("finished");
    expect(ids(plan.heroes)).toEqual(["match-2"]);
  });

  test.each([
    ["early", 2, 30, 10, 2],
    ["halfway", 20, 20, 8, 4],
    ["late", 30, 3, 3, 9],
  ])(
    "shares the rows between the lists: %s",
    (_name, played, waiting, upcoming, results) => {
      const plan = planScreen(
        [
          ...createMatches(played, "finalized"),
          createMatch(50, "in_progress"),
          ...createMatches(waiting, "scheduled", 51),
        ],
        tables,
      );

      expect(plan.upcoming).toHaveLength(upcoming);
      expect(plan.results).toHaveLength(results);
    },
  );

  test("moves on to the knockout rounds when the groups are finished", () => {
    const knockout = createRound("Semifinale", 2);

    expect(
      planScreen([createMatch(0, "in_progress"), ...knockout], tables).phase,
    ).toBe("groups");
    expect(
      planScreen([createMatch(0, "disputed"), ...knockout], tables).phase,
    ).toBe("groups");

    const plan = planScreen([createMatch(0, "finalized"), ...knockout], tables);
    expect(plan.phase).toBe("knockout");
    expect(plan.rounds.map((round) => round.title)).toEqual(["Semifinale"]);
  });

  test("copes with an empty tournament", () => {
    expect(planScreen([], [])).toMatchObject({ heroes: [], results: [] });
  });
});

describe("knockout rounds", () => {
  const titles = (matches: ScoreboardMatch[]) =>
    roundsAroundNow(groupIntoRounds(matches)).map((round) => round.title);

  test("lets the finals share a column", () => {
    const rounds = groupIntoRounds([
      ...createRound("Semifinale", 2),
      ...createRound("Bronsefinale", 1),
      ...createRound("Finale", 1),
    ]);

    expect(rounds.map((round) => [round.title, round.matches.length])).toEqual([
      ["Semifinale", 2],
      ["Finale", 2],
    ]);
  });

  test("follows the round being played when there are too many", () => {
    const rest = [...createRound("Semifinale", 2), ...createRound("Finale", 1)];

    expect(
      titles([
        ...createRound("Åttedelsfinale", 8),
        ...createRound("Kvartfinale", 4),
        ...rest,
      ]),
    ).toEqual(["Åttedelsfinale", "Kvartfinale"]);
    expect(
      titles([
        ...createRound("Åttedelsfinale", 8, "finalized"),
        ...createRound("Kvartfinale", 4),
        ...rest,
      ]),
    ).toEqual(["Kvartfinale", "Semifinale", "Finale"]);
  });

  test("keeps the way to the final when everything is finished", () => {
    expect(
      titles([
        ...createRound("Kvartfinale", 4, "finalized"),
        ...createRound("Semifinale", 2, "finalized"),
        ...createRound("Finale", 1, "finalized"),
      ]),
    ).toEqual(["Kvartfinale", "Semifinale", "Finale"]);
  });

  test("copes without any", () => {
    expect(titles([])).toEqual([]);
  });
});

test.each([
  [{ groupCode: "A", code: "A-01" }, "A"],
  [{ groupCode: "Gruppe B" }, "B"],
  [{ code: "Kvartfinale 2" }, "KF 2"],
  [{ code: "Semifinale 1" }, "SF 1"],
  [{ code: "Bronsefinale" }, "Bronse"],
  [{ code: "Finale" }, "Finale"],
  [{}, ""],
])("shortMatchLabel(%o) is %s", (match, expected) => {
  expect(shortMatchLabel(match)).toBe(expected);
});

test.each([
  ["a win", "finalized", { score: 2 }, { score: 1 }, "home"],
  ["extra time", "finalized", { score: 1 }, { score: 1, extraTime: 1 }, "away"],
  [
    "penalties",
    "finalized",
    { score: 1, penalties: 4 },
    { score: 1, penalties: 3 },
    "home",
  ],
  ["a draw", "finalized", { score: 1 }, { score: 1 }, null],
  ["a match being played", "in_progress", { score: 2 }, { score: 1 }, null],
] as const)("winningSide after %s", (_name, status, home, away, expected) => {
  const match = createMatch(0, status, {
    home: { entryId: "home", name: "Nissefoss", ...home },
    away: { entryId: "away", name: "Glitterdal", ...away },
  });

  expect(winningSide(match)).toBe(expected);
});
