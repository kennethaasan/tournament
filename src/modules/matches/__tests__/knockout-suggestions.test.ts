import { describe, expect, it } from "vitest";
import {
  type KnockoutMatchInput,
  suggestKnockoutTeams,
} from "@/modules/matches/knockout-suggestions";

let nextId = 0;

function match(overrides: Partial<KnockoutMatchInput>): KnockoutMatchInput {
  nextId += 1;
  return {
    id: `match-${nextId}`,
    code: null,
    groupId: null,
    groupCode: null,
    status: "scheduled",
    outcome: null,
    homeEntryId: null,
    awayEntryId: null,
    homeName: null,
    awayName: null,
    homeLabel: null,
    awayLabel: null,
    homeScore: 0,
    awayScore: 0,
    ...overrides,
  };
}

function groupMatch(
  groupCode: string,
  home: string,
  away: string,
  homeScore: number,
  awayScore: number,
  status = "finalized",
) {
  return match({
    groupId: `group-${groupCode}`,
    groupCode,
    status,
    homeEntryId: home,
    awayEntryId: away,
    homeName: `Lag ${home}`,
    awayName: `Lag ${away}`,
    homeScore,
    awayScore,
  });
}

function resolve(label: string, others: KnockoutMatchInput[]) {
  const [slot] = suggestKnockoutTeams([
    ...others,
    match({ code: "Neste", homeLabel: label }),
  ]).filter((candidate) => candidate.label === label);
  return slot?.resolution;
}

const GROUP_A = [
  groupMatch("A", "a1", "a2", 2, 0),
  groupMatch("A", "a1", "a3", 1, 0),
  groupMatch("A", "a2", "a3", 3, 1),
];

describe("suggestKnockoutTeams", () => {
  it.each([
    ["Vinner gruppe A", "a1"],
    ["vinner  av Gruppe a", "a1"],
    ["1. plass gruppe A", "a1"],
    ["Gruppevinner pulje A", "a1"],
    ["Toer gruppe A", "a2"],
    ["2. plass Gruppe A", "a2"],
    ["Nr. 2 i gruppe A", "a2"],
    ["Andreplass gruppe A", "a2"],
    ["3. plass gruppe A", "a3"],
  ])("reads %s from the group table", (label, entryId) => {
    expect(resolve(label, GROUP_A)).toEqual({
      type: "team",
      team: { entryId, name: `Lag ${entryId}` },
    });
  });

  it.each(["Vinner gruppe X", "Beste toer", "Seed 1", "4. plass gruppe A"])(
    "does not guess for %s",
    (label) => {
      expect(resolve(label, GROUP_A)).toEqual({ type: "unknown" });
    },
  );

  it("waits until every group match is finished", () => {
    const matches = [
      ...GROUP_A.slice(0, 1),
      groupMatch("A", "a1", "a3", 5, 0, "in_progress"),
      groupMatch("A", "a2", "a3", 0, 0, "scheduled"),
    ];

    expect(resolve("Vinner gruppe A", matches)).toEqual({
      type: "waiting",
      reason: "Venter på 2 kamper i gruppe A",
    });
  });

  it("waits while a group match is disputed", () => {
    const matches = [
      ...GROUP_A.slice(0, 2),
      groupMatch("A", "a2", "a3", 3, 1, "disputed"),
    ];

    expect(resolve("Toer gruppe A", matches)).toEqual({
      type: "waiting",
      reason: "Gruppe A har en kamp i tvist",
    });
  });

  it("asks for a draw instead of picking a team when teams are level", () => {
    const matches = [
      groupMatch("A", "a1", "a2", 1, 1),
      groupMatch("A", "a1", "a3", 2, 0),
      groupMatch("A", "a2", "a3", 2, 0),
    ];
    const tie = {
      type: "tie",
      candidates: [
        { entryId: "a1", name: "Lag a1" },
        { entryId: "a2", name: "Lag a2" },
      ],
    };

    expect(resolve("Vinner gruppe A", matches)).toEqual(tie);
    expect(resolve("Toer gruppe A", matches)).toEqual(tie);
    expect(resolve("3. plass gruppe A", matches)).toMatchObject({
      type: "team",
      team: { entryId: "a3" },
    });
  });

  it.each([
    ["Vinner kvartfinale 1", "k2"],
    ["Vinner av KF1", "k2"],
    ["Taper kvartfinale 1", "k1"],
  ])("reads %s from the match result", (label, entryId) => {
    const quarterfinal = match({
      code: "Kvartfinale 1",
      status: "finalized",
      outcome: "away_win",
      homeEntryId: "k1",
      awayEntryId: "k2",
      homeName: "Lag k1",
      awayName: "Lag k2",
    });

    expect(resolve(label, [quarterfinal])).toEqual({
      type: "team",
      team: { entryId, name: `Lag ${entryId}` },
    });
  });

  it("does not advance anyone from a drawn or unfinished match", () => {
    const quarterfinal = {
      code: "Kvartfinale 1",
      homeEntryId: "k1",
      awayEntryId: "k2",
    };

    expect(
      resolve("Vinner kvartfinale 1", [
        match({ ...quarterfinal, status: "finalized", outcome: "draw" }),
      ]),
    ).toEqual({
      type: "waiting",
      reason:
        "Kvartfinale 1 har ingen vinner. Før ekstraomganger eller straffer",
    });
    expect(
      resolve("Vinner kvartfinale 1", [
        match({ ...quarterfinal, status: "in_progress", homeScore: 3 }),
      ]),
    ).toEqual({ type: "waiting", reason: "Venter på Kvartfinale 1" });
  });

  it("does not guess when two matches share the same code", () => {
    const duplicate = {
      code: "KF1",
      status: "finalized",
      outcome: "home_win",
      homeEntryId: "k1",
    };

    expect(resolve("Vinner KF1", [match(duplicate), match(duplicate)])).toEqual(
      { type: "unknown" },
    );
  });

  it("does not mix groups that share a code across stages", () => {
    const otherStage = GROUP_A.map((groupStageMatch) => ({
      ...groupStageMatch,
      groupId: "group-A-stage-2",
    }));

    expect(resolve("Vinner gruppe A", [...GROUP_A, ...otherStage])).toEqual({
      type: "unknown",
    });
  });

  it("includes started matches as not editable", () => {
    const slots = suggestKnockoutTeams([
      ...GROUP_A,
      match({
        status: "in_progress",
        homeLabel: "Vinner gruppe A",
        homeEntryId: "a1",
      }),
      match({ homeLabel: "Toer gruppe A", homeEntryId: "a1" }),
    ]);

    expect(slots).toMatchObject([
      { isEditable: false, hasConflict: true },
      { isEditable: true, hasConflict: true },
    ]);
  });

  it("skips group matches and sides without a label", () => {
    const slots = suggestKnockoutTeams([
      ...GROUP_A,
      match({
        id: "final",
        homeLabel: "Vinner gruppe A",
        homeEntryId: "a3",
        homeName: "Lag a3",
      }),
    ]);

    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      matchId: "final",
      side: "home",
      groupPosition: "group-A:1",
      hasConflict: false,
      isEditable: true,
      current: { entryId: "a3", name: "Lag a3" },
      resolution: { type: "team", team: { entryId: "a1" } },
    });
  });
});
