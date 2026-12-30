import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SquadManager } from "../squad-manager";

const person = {
  id: "person-1",
  full_name: "Kristoffer Eksempel",
  first_name: "Kristoffer",
  last_name: "Eksempel",
  preferred_name: "Kris",
};

vi.mock("@/lib/api/entries-client", () => ({
  fetchEditionEntries: async () => [
    { entry: { id: "entry-1" }, team: { id: "team-1", name: "Testlaget" } },
  ],
}));

vi.mock("@/lib/api/squads-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/squads-client")>()),
  ensureEntrySquad: async () => ({ id: "squad-1" }),
  fetchSquadDetails: async () => ({
    members: [
      {
        id: "member-1",
        membership_id: "membership-1",
        jersey_number: 7,
        person,
      },
    ],
    locked_at: null,
  }),
}));

vi.mock("@/lib/api/teams-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/teams-client")>()),
  fetchTeamRoster: async () => ({
    team: { id: "team-1", name: "Testlaget" },
    members: [
      {
        membership_id: "membership-1",
        person,
        role: "player",
        status: "active",
      },
    ],
  }),
}));

test("shows full name and nickname in both the squad and the roster", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SquadManager editionId="edition-1" teamId="team-1" />
    </QueryClientProvider>,
  );

  await screen.findByText("#7");
  expect(screen.getAllByText(/Kristoffer Eksempel \(«Kris»\)/)).toHaveLength(2);
});
