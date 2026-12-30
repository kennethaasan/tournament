import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SquadManager } from "../squad-manager";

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
        jersey_number: 0,
        person: { id: "person-1", full_name: "Ola Nordmann" },
      },
    ],
    locked_at: null,
  }),
}));

vi.mock("@/lib/api/teams-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/teams-client")>()),
  fetchTeamRoster: async () => ({
    team: { id: "team-1", name: "Testlaget" },
    members: [],
  }),
}));

test("shows shirt number 0 in the squad", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SquadManager editionId="edition-1" teamId="team-1" />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("#0")).toBeInTheDocument();
});
