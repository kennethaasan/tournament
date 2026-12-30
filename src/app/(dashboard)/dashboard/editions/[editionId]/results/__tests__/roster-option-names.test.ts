import { expect, test } from "vitest";
import type { TeamRoster } from "@/lib/api/teams-client";
import { buildRosterOptions } from "../results-helpers";

test("lists scorers by full name, with the nickname in addition", () => {
  const createMember = (id: string, nickname: string | null) => ({
    membership_id: id,
    person: {
      id: `person-${id}`,
      full_name: "Kristoffer Eksempel",
      preferred_name: nickname,
    },
    role: "player",
    status: "active",
  });
  const roster = {
    members: [createMember("1", "Kris"), createMember("2", null)],
  } as TeamRoster;

  const options = buildRosterOptions(roster, [
    { membership_id: "1", jersey_number: 7 },
  ]);

  expect(options.map((option) => option.label)).toEqual([
    "Kristoffer Eksempel («Kris») (#7)",
    "Kristoffer Eksempel",
  ]);
});
