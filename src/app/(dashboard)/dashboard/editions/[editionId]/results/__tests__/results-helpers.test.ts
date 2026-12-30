import { describe, expect, test } from "vitest";
import type { TeamRoster } from "@/lib/api/teams-client";
import { buildRosterOptions } from "../results-helpers";

const roster = {
  members: [
    {
      membership_id: "membership-1",
      person: { id: "person-1", full_name: "Ola Nordmann" },
      role: "player",
      status: "active",
    },
  ],
} as TeamRoster;

function buildOption(jerseyNumber: number | null) {
  return buildRosterOptions(roster, [
    { membership_id: "membership-1", jersey_number: jerseyNumber },
  ])[0];
}

describe("buildRosterOptions", () => {
  test("shows shirt number 0 without a warning", () => {
    expect(buildOption(0)).toEqual({
      value: "membership-1",
      label: "Ola Nordmann (#0)",
      jerseyNumber: 0,
      warning: undefined,
    });
  });

  test("warns when the shirt number is missing", () => {
    expect(buildOption(null)).toMatchObject({
      label: "Ola Nordmann",
      warning: "Mangler draktnummer for denne utgaven",
    });
  });
});
