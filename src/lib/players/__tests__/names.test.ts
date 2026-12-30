import { describe, expect, test } from "vitest";
import { formatPlayerName, getFullName } from "../names";

describe("formatPlayerName", () => {
  test("adds the nickname after the full name", () => {
    expect(formatPlayerName("Kristoffer Eksempel", "Kris")).toBe(
      "Kristoffer Eksempel («Kris»)",
    );
  });

  test.each([null, undefined, " ", "kristoffer", "Kristoffer Eksempel"])(
    "leaves out a nickname that adds nothing: %s",
    (nickname) => {
      expect(formatPlayerName("Kristoffer Eksempel", nickname)).toBe(
        "Kristoffer Eksempel",
      );
    },
  );
});

test("getFullName handles a missing last name", () => {
  expect(getFullName({ firstName: "Kristoffer ", lastName: "" })).toBe(
    "Kristoffer",
  );
});
