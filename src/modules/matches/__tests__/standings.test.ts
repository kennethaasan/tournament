import { describe, expect, it } from "vitest";
import {
  buildStandings,
  findUnresolvedTies,
  type StandingMatch,
} from "@/modules/matches/standings";

const TEAMS = ["A", "B", "C", "D"].map((id) => ({ id, name: `Lag ${id}` }));

function played(
  home: string,
  away: string,
  homeScore: number,
  awayScore: number,
  status = "finalized",
): StandingMatch {
  return { homeEntryId: home, awayEntryId: away, homeScore, awayScore, status };
}

function order(matches: StandingMatch[], teams = TEAMS) {
  return buildStandings(matches, teams).map((row) => row.entryId);
}

describe("buildStandings", () => {
  it("ranks by points, then goal difference, then goals scored", () => {
    const matches = [
      played("A", "D", 1, 0),
      played("B", "D", 3, 0),
      played("C", "D", 4, 1),
    ];

    expect(order(matches)).toEqual(["C", "B", "A", "D"]);
    expect(buildStandings(matches, TEAMS)[0]).toMatchObject({
      position: 1,
      played: 1,
      won: 1,
      goalsFor: 4,
      goalsAgainst: 1,
      goalDifference: 3,
      points: 3,
    });
  });

  it("uses head-to-head when everything else is level", () => {
    const matches = [
      played("B", "A", 1, 0),
      played("A", "C", 1, 0),
      played("D", "B", 1, 0),
      played("D", "C", 5, 0),
    ];

    expect(order(matches)).toEqual(["D", "B", "A", "C"]);
    expect(findUnresolvedTies(matches, TEAMS)).toEqual([]);
  });

  it("ignores matches that are not finished and teams outside the group", () => {
    const matches = [
      played("A", "B", 0, 9, "in_progress"),
      played("A", "X", 9, 0),
      played("A", "B", 1, 0),
    ];

    const [first] = buildStandings(matches, TEAMS.slice(0, 2));
    expect(first).toMatchObject({ entryId: "A", played: 1, goalsFor: 1 });
  });

  it("lists teams that cannot be separated alphabetically", () => {
    const teams = [
      { id: "1", name: "Østa" },
      { id: "2", name: "Ærlig" },
    ];

    expect(order([played("1", "2", 2, 2)], teams)).toEqual(["2", "1"]);
  });
});

describe("findUnresolvedTies", () => {
  it("reports teams that are level on every criterion", () => {
    const matches = [
      played("A", "B", 1, 1),
      played("A", "C", 2, 0),
      played("B", "C", 2, 0),
    ];

    expect(findUnresolvedTies(matches, TEAMS.slice(0, 3))).toEqual([
      ["A", "B"],
    ]);
  });

  it("only keeps the teams head-to-head could not separate", () => {
    const matches = [
      played("A", "B", 1, 0),
      played("B", "C", 1, 0),
      played("C", "A", 1, 0),
      played("D", "A", 1, 0),
      played("D", "B", 1, 0),
      played("D", "C", 1, 0),
    ];

    expect(findUnresolvedTies(matches, TEAMS)).toEqual([["A", "B", "C"]]);
  });
});
