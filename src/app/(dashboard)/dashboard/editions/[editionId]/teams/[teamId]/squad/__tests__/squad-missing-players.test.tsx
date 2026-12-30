import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fetchSquadDetails, importSquadMembers } from "@/lib/api/squads-client";
import { SquadManager } from "../squad-manager";

vi.mock("@/lib/api/entries-client", () => ({
  fetchEditionEntries: async () => [
    { entry: { id: "entry-1" }, team: { id: "team-1", name: "Testlaget" } },
  ],
}));

vi.mock("@/lib/api/squads-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/squads-client")>()),
  ensureEntrySquad: async () => ({ id: "squad-1" }),
  fetchSquadDetails: vi.fn(),
  importSquadMembers: vi.fn(),
}));

vi.mock("@/lib/api/teams-client", async (importOriginal) => {
  const createMember = (
    id: string,
    firstName: string,
    overrides: { nickname?: string; role?: string; status?: string } = {},
  ) => ({
    membership_id: id,
    person: {
      id: `person-${id}`,
      first_name: firstName,
      last_name: "Eksempel",
      full_name: `${overrides.nickname ?? firstName} Eksempel`,
      preferred_name: overrides.nickname ?? null,
    },
    role: overrides.role ?? "player",
    status: overrides.status ?? "active",
  });
  return {
    ...(await importOriginal<typeof import("@/lib/api/teams-client")>()),
    fetchTeamRoster: async () => ({
      team: { id: "team-1", name: "Testlaget" },
      members: [
        createMember("1", "Anna"),
        createMember("2", "Kristoffer", { nickname: "Kris" }),
        createMember("3", "Berit"),
        createMember("4", "Trude", { role: "coach" }),
        createMember("5", "Sluttet", { status: "inactive" }),
      ],
    }),
  };
});

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const importMock = vi.mocked(importSquadMembers);

function mockSquad(membershipIds: string[]) {
  vi.mocked(fetchSquadDetails).mockResolvedValue({
    members: membershipIds.map((id) => ({
      id: `member-${id}`,
      squad_id: "squad-1",
      membership_id: id,
      person_id: `person-${id}`,
      jersey_number: null,
    })),
    locked_at: null,
  } as unknown as Awaited<ReturnType<typeof fetchSquadDetails>>);
}

function renderSquad() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SquadManager editionId="edition-1" teamId="team-1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  importMock.mockReset();
  importMock.mockResolvedValue({ added: 2, updated: 0, removed: 0 });
  mockSquad(["1"]);
});

afterEach(cleanup);

test("adds all players missing from the squad in one request", async () => {
  renderSquad();

  await screen.findByRole("heading", {
    name: "2 spillere i stallen er ikke i troppen",
  });
  expect(
    screen.getByText(/Kristoffer Eksempel, Berit Eksempel\./),
  ).toBeInTheDocument();

  mockSquad(["1", "2", "3"]);
  fireEvent.click(screen.getByRole("button", { name: "Legg alle i troppen" }));

  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: /er ikke i troppen/ }),
    ).toBeNull(),
  );
  expect(importMock).toHaveBeenCalledTimes(1);
  expect(importMock).toHaveBeenCalledWith("squad-1", {
    players: [{ membership_id: "2" }, { membership_id: "3" }],
    remove: [],
  });
});

test("recognises a pasted player who is registered with a nickname", async () => {
  renderSquad();

  fireEvent.click(
    await screen.findByRole("button", { name: "Lim inn spillerliste" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Spillere" }), {
    target: { value: "9 Kristoffer Eksempel" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Se over listen" }));
  fireEvent.click(screen.getByRole("button", { name: "Lagre listen" }));

  await waitFor(() => expect(importMock).toHaveBeenCalledTimes(1));
  expect(importMock.mock.lastCall?.[1].players).toEqual([
    { membership_id: "2", jersey_number: 9 },
  ]);
});
