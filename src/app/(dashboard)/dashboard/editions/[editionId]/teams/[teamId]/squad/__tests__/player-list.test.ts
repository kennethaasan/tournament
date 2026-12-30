import { describe, expect, test } from "vitest";
import {
  NEW_PLAYER,
  type PlayerListRow,
  parsePlayerList,
  type RosterPlayer,
  reviewPlayerList,
  type SquadPlayer,
  toImportRequest,
} from "../player-list";

function parsed(text: string) {
  return parsePlayerList(text).rows.map((row) => [
    row.jerseyNumber,
    row.firstName,
    row.lastName,
  ]);
}

function squadPlayer(overrides: Partial<SquadPlayer>): SquadPlayer {
  return {
    memberId: "m1",
    membershipId: "s1",
    name: "Ola Nordmann",
    jerseyNumber: null,
    eventCount: 0,
    ...overrides,
  };
}

function review(
  rows: string | PlayerListRow[],
  options: {
    squad?: SquadPlayer[];
    roster?: RosterPlayer[];
    removed?: string[];
    canModifyExisting?: boolean;
  } = {},
) {
  return reviewPlayerList({
    rows: typeof rows === "string" ? parsePlayerList(rows).rows : rows,
    squad: options.squad ?? [],
    roster: options.roster ?? [],
    removedMemberIds: new Set(options.removed),
    canModifyExisting: options.canModifyExisting ?? true,
  });
}

describe("parsePlayerList", () => {
  test.each([
    ["10 Ola Nordmann", ["10", "Ola", "Nordmann"]],
    ["#10 Ola Nordmann", ["10", "Ola", "Nordmann"]],
    ["10. Ola Nordmann", ["10", "Ola", "Nordmann"]],
    ["10 - Ola Nordmann", ["10", "Ola", "Nordmann"]],
    ["10\tOla\tNordmann", ["10", "Ola", "Nordmann"]],
    ["Nr. 10 Ola Nordmann", ["10", "Ola", "Nordmann"]],
    ["Ola Nordmann 10", ["10", "Ola", "Nordmann"]],
    ["Ola Nordmann, 10", ["10", "Ola", "Nordmann"]],
    ["Ola Nordmann (10)", ["10", "Ola", "Nordmann"]],
    ["Ola Nordmann nr 10", ["10", "Ola", "Nordmann"]],
    ["Ola Nordmann #07", ["7", "Ola", "Nordmann"]],
    ["3. Ola Nordmann 10", ["10", "Ola", "Nordmann"]],
    ["- Kari Anne Moe-Hansen", ["", "Kari Anne", "Moe-Hansen"]],
    ["Nordmann, Ola 10", ["10", "Ola", "Nordmann"]],
    ["10 Ola Nordmann (K)", ["10", "Ola", "Nordmann"]],
    ["Ola", ["", "Ola", ""]],
  ])("reads %j", (line, expected) => {
    expect(parsed(line)).toEqual([expected]);
  });

  test("skips empty lines and headings", () => {
    expect(
      parsed("Nr\tNavn\r\n\r\n10 Ola Nordmann\r\n  \r\nKari Hansen"),
    ).toEqual([
      ["10", "Ola", "Nordmann"],
      ["", "Kari", "Hansen"],
    ]);
  });

  test("notices a list that is numbered 1, 2, 3", () => {
    expect(parsePlayerList("1. A B\n2. C D\n3. E F").isNumberedFromOne).toBe(
      true,
    );
    expect(parsePlayerList("1. A B\n2. C D\n4. E F").isNumberedFromOne).toBe(
      false,
    );
  });
});

describe("reviewPlayerList", () => {
  test("recognises registered players regardless of case, accents and order", () => {
    const result = review("NORDMANN, André 9\nKari Hansen", {
      squad: [squadPlayer({ name: "Andre Nordmann", jerseyNumber: 7 })],
      roster: [{ membershipId: "s2", name: "Kari Hansen" }],
    });

    expect(result.hasErrors).toBe(false);
    expect(result.missingPlayers).toEqual([]);
    expect(toImportRequest(result, new Set())).toEqual({
      players: [
        { member_id: "m1", jersey_number: 9 },
        { membership_id: "s2", jersey_number: null },
      ],
      remove: [],
    });
  });

  test("keeps the registered number when the list has none", () => {
    const result = review("Ola Nordmann", {
      squad: [squadPlayer({ jerseyNumber: 7 })],
    });

    expect(toImportRequest(result, new Set()).players).toEqual([
      { member_id: "m1" },
    ]);
  });

  test.each(["Ola Nordman", "Ola Johan Nordmann", "Ola"])(
    "asks whether %s is a player with a similar name",
    (name) => {
      const squad = [squadPlayer({})];
      const [undecided] = review(name, { squad }).rows;
      expect(undecided?.needsChoice).toBe(true);
      expect(undecided?.errors).toHaveLength(1);

      const row = parsePlayerList(name).rows[0] as PlayerListRow;
      const decided = review([{ ...row, choice: "member:m1" }], { squad });
      expect(decided.hasErrors).toBe(false);
      expect(decided.missingPlayers).toEqual([]);
    },
  );

  test("lets the user add another player with the same name", () => {
    const row = parsePlayerList("8 Ola Nordmann").rows[0] as PlayerListRow;
    const result = review([{ ...row, choice: NEW_PLAYER }], {
      squad: [squadPlayer({})],
    });

    expect(result.hasErrors).toBe(false);
    expect(toImportRequest(result, new Set()).players).toEqual([
      {
        person: { first_name: "Ola", last_name: "Nordmann" },
        jersey_number: 8,
        allow_same_name: true,
      },
    ]);
  });

  test("reports players and numbers that are listed twice", () => {
    const result = review("10 Ola Nordmann\n10 Kari Hansen\nKari Hansen");

    expect(result.rows.map((row) => row.errors)).toEqual([
      ["Nummer 10 står også på Kari Hansen."],
      ["Nummer 10 står også på Ola Nordmann."],
      ["Navnet står to ganger på listen."],
    ]);
  });

  test("reports a number held by a player who is not on the list", () => {
    const squad = [squadPlayer({ jerseyNumber: 10 })];

    expect(review("10 Kari Hansen", { squad }).rows[0]?.errors).toEqual([
      "Nummer 10 har Ola Nordmann, som ikke står på listen.",
    ]);
    expect(review("10 Kari Hansen", { squad, removed: ["m1"] }).hasErrors).toBe(
      false,
    );
  });

  test("needs a full name and a valid number for new players", () => {
    expect(review("Ola").rows[0]?.errors).toEqual([
      "Fyll inn både fornavn og etternavn.",
    ]);
    expect(review("Ola Nordmann 2010").rows[0]?.errors).toEqual([
      "Navnet inneholder tall.",
    ]);
    const row = parsePlayerList("Ola Nordmann").rows[0] as PlayerListRow;
    expect(review([{ ...row, jerseyNumber: "1a" }]).rows[0]?.errors).toEqual([
      "Draktnummeret må være et tall fra 0 til 999.",
    ]);
  });

  test("does not change numbers when existing players are locked", () => {
    const result = review("9 Ola Nordmann", {
      squad: [squadPlayer({ jerseyNumber: 7 })],
      canModifyExisting: false,
    });

    expect(toImportRequest(result, new Set()).players).toEqual([
      { member_id: "m1" },
    ]);
  });

  test("confirms goals and cards only for players who have them", () => {
    const result = review("Kari Hansen", {
      squad: [
        squadPlayer({ eventCount: 2 }),
        squadPlayer({ memberId: "m2", membershipId: "s2", name: "Per Olsen" }),
      ],
    });

    expect(toImportRequest(result, new Set(["m1", "m2"])).remove).toEqual([
      { member_id: "m1", confirm_events: true },
      { member_id: "m2" },
    ]);
  });
});
