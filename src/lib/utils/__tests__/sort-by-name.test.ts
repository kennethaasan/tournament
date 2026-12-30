import { describe, expect, test } from "vitest";
import { sortByName } from "../sort-by-name";

describe("sortByName", () => {
  test("sorts with Norwegian letters last and ignores case and padding", () => {
    const names = ["Åse", "Ørjan", "emil ", " Ærlend", "Anders", "Zara"];

    expect(sortByName(names, (name) => name)).toEqual([
      "Anders",
      "emil ",
      "Zara",
      " Ærlend",
      "Ørjan",
      "Åse",
    ]);
  });

  test("does not change the original list", () => {
    const names = ["Bo", "Ada"];

    sortByName(names, (name) => name);

    expect(names).toEqual(["Bo", "Ada"]);
  });
});
