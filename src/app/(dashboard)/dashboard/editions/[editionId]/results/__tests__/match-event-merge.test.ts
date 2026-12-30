import { describe, expect, test } from "vitest";
import { mergeEventRows } from "../match-event-merge";
import { createEventDraft } from "../results-helpers";

const goal = (minute: number, squadMemberId = "player-1") =>
  createEventDraft({ minute: String(minute), squadMemberId });

function merge(input: {
  baseline: ReturnType<typeof goal>[];
  stored: ReturnType<typeof goal>[];
  rows: ReturnType<typeof goal>[];
}) {
  return mergeEventRows({
    ...input,
    getPlayerKey: (row) => row.squadMemberId ?? row.membershipId,
  })?.map((row) => Number(row.minute));
}

describe("mergeEventRows", () => {
  test("leaves the rows alone when the stored events are the same", () => {
    expect(
      merge({
        baseline: [goal(1), goal(2)],
        stored: [goal(2), goal(1)],
        rows: [goal(1), goal(2), goal(3)],
      }),
    ).toBeUndefined();
  });

  test("combines what was added and removed on both devices", () => {
    expect(
      merge({
        baseline: [goal(1), goal(2), goal(3)],
        stored: [goal(2), goal(3), goal(4)],
        rows: [goal(1), goal(3), goal(5)],
      }),
    ).toEqual([3, 4, 5]);
  });

  test("shows both versions when the same event was changed on both devices", () => {
    expect(
      merge({ baseline: [goal(1)], stored: [goal(2)], rows: [goal(3)] }),
    ).toEqual([2, 3]);
  });

  test("counts equal events separately", () => {
    expect(
      merge({
        baseline: [goal(0)],
        stored: [goal(0), goal(0)],
        rows: [goal(0), goal(0)],
      }),
    ).toEqual([0, 0, 0]);
  });
});
