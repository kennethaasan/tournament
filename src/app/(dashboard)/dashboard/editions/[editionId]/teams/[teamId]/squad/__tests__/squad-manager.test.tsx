import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SquadManager } from "../squad-manager";

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
  useQueryClient: vi.fn(),
}));

const TEAM_ID = "team-1";

function person(id: string, name: string) {
  const [firstName, lastName] = name.split(" ");
  return { id, full_name: name, first_name: firstName, last_name: lastName };
}

const ROSTER = {
  team: { id: TEAM_ID, name: "Testlaget", slug: "testlaget" },
  members: [
    ["m-1", "Øyvind Tropp"],
    ["m-2", "Carl Tropp"],
    ["m-3", "Anders Tropp"],
    ["m-4", "Åse Stall"],
    ["m-5", "Berit Stall"],
  ].map(([id = "", name = ""]) => ({
    membership_id: id,
    person: person(id, name),
    role: "player",
    status: "active",
  })),
};

const SQUAD = {
  members: [
    { id: "s-1", membership_id: "m-1", jersey_number: 1 },
    { id: "s-2", membership_id: "m-2", jersey_number: null },
    { id: "s-3", membership_id: "m-3", jersey_number: 99 },
  ].map((member) => ({
    ...member,
    person: ROSTER.members.find(
      (row) => row.membership_id === member.membership_id,
    )?.person,
  })),
  locked_at: null,
};

function dataFor(queryKey: readonly unknown[]) {
  if (queryKey[0] === "team") {
    return ROSTER;
  }
  if (queryKey[0] === "squad") {
    return SQUAD;
  }
  if (queryKey.includes("squad")) {
    return { id: "squad-1", locked_at: null };
  }
  return [
    {
      entry: {
        id: "entry-1",
        team_id: TEAM_ID,
        edition_id: "edition-1",
        status: "approved",
      },
      team: ROSTER.team,
    },
  ];
}

describe("SquadManager", () => {
  beforeEach(() => {
    vi.mocked(useQueryClient).mockReturnValue({
      invalidateQueries: vi.fn(),
    } as unknown as ReturnType<typeof useQueryClient>);
    vi.mocked(useMutation).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useMutation>);
    vi.mocked(useQuery).mockImplementation(
      (options) =>
        ({
          data: dataFor(options.queryKey),
          isLoading: false,
          error: null,
        }) as unknown as ReturnType<typeof useQuery>,
    );
  });

  afterEach(() => {
    cleanup();
  });

  test("lists both the squad and the roster alphabetically", () => {
    const { container } = render(
      <SquadManager editionId="edition-1" teamId={TEAM_ID} />,
    );

    expect(screen.getByText(/Tropp for denne utgaven/)).toBeInTheDocument();
    const names =
      container.textContent?.match(
        /(Øyvind|Carl|Anders|Åse|Berit) (Tropp|Stall)/g,
      ) ?? [];

    expect(names).toEqual([
      "Anders Tropp",
      "Carl Tropp",
      "Øyvind Tropp",
      "Anders Tropp",
      "Berit Stall",
      "Carl Tropp",
      "Øyvind Tropp",
      "Åse Stall",
    ]);
  });
});
