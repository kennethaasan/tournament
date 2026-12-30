import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { components } from "@/lib/api/generated/openapi";
import {
  fetchEditionMatches,
  fetchMatch,
  updateMatch,
} from "@/lib/api/matches-client";
import { createProblem } from "@/lib/errors/problem";
import { MATCH_EVENTS_CONFLICT_TYPE } from "@/lib/matches/problems";
import { ResultsDashboard } from "../results-dashboard";
import type { Match } from "../results-types";

vi.mock("@/lib/api/matches-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/matches-client")>()),
  fetchEditionMatches: vi.fn(),
  fetchMatch: vi.fn(),
  updateMatch: vi.fn(),
  deleteMatch: vi.fn(),
}));

vi.mock("@/lib/api/entries-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/entries-client")>()),
  fetchEditionEntries: vi.fn(async () => []),
}));

vi.mock("@/lib/api/venues-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/venues-client")>()),
  fetchEditionVenues: vi.fn(async () => []),
}));

vi.mock("@/lib/api/squads-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/squads-client")>()),
  ensureEntrySquad: vi.fn(async (entryId: string) => ({
    id: `squad-${entryId}`,
  })),
  fetchSquadMembers: vi.fn(async () => []),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/editions/edition-1/results",
}));

const POLL_WAIT_MS = 6_000;

const liveMatch: Match = {
  id: "match-1",
  edition_id: "edition-1",
  status: "in_progress",
  kickoff_at: "2026-12-30T10:00:00.000Z",
  venue_id: null,
  code: "A1",
  home_entry_id: null,
  home_entry_name: "Team A",
  away_entry_id: null,
  away_entry_name: "Team B",
  home_score: { regulation: 0 },
  away_score: { regulation: 0 },
};

type UpdateMatchRequest = components["schemas"]["UpdateMatchRequest"];

let serverMatch: Match;

function lastPayload(): UpdateMatchRequest | undefined {
  return vi.mocked(updateMatch).mock.lastCall?.[1];
}

async function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ResultsDashboard editionId="edition-1" />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Rediger" });
}

async function waitForNextPoll() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(POLL_WAIT_MS);
  });
}

async function openEditor() {
  fireEvent.click(screen.getByRole("button", { name: "Rediger" }));
  return screen.findByLabelText("Mål Team A", { selector: "input" });
}

function saveEditor() {
  fireEvent.click(screen.getByRole("button", { name: "Lagre kamp" }));
}

describe("ResultsDashboard with results registered on two devices", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({})),
    );
    serverMatch = liveMatch;
    vi.mocked(fetchEditionMatches).mockImplementation(async () => [
      serverMatch,
    ]);
    vi.mocked(fetchMatch).mockImplementation(async () => ({
      ...serverMatch,
      events: [],
    }));
    vi.mocked(updateMatch).mockImplementation(async (_matchId, payload) => {
      serverMatch = {
        ...serverMatch,
        status: payload.status ?? serverMatch.status,
        home_score: payload.score?.home ?? serverMatch.home_score,
        away_score: payload.score?.away ?? serverMatch.away_score,
      };
      return serverMatch;
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("finalizing from an outdated list does not send the outdated score", async () => {
    await renderDashboard();

    // Another device registers 2-1 before this list has been refreshed.
    serverMatch = {
      ...liveMatch,
      home_score: { regulation: 2 },
      away_score: { regulation: 1 },
    };
    fireEvent.click(
      screen.getByRole("button", { name: "Fullfør Team A mot Team B" }),
    );

    expect(await screen.findByText("2 – 1")).toBeInTheDocument();
    expect(serverMatch).toMatchObject({
      status: "finalized",
      home_score: { regulation: 2 },
      away_score: { regulation: 1 },
    });
    expect(lastPayload()).toEqual({
      status: "finalized",
      expected: { status: "in_progress" },
    });
  });

  test("quick score buttons tell the API which result they are based on", async () => {
    await renderDashboard();

    fireEvent.click(screen.getByRole("button", { name: "Øk mål for Team A" }));

    await waitFor(() => expect(updateMatch).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({
      score: { home: { regulation: 1 }, away: { regulation: 0 } },
      expected: {
        status: "in_progress",
        home_score: { regulation: 0 },
        away_score: { regulation: 0 },
      },
    });
  });

  test("shows results registered on another device without a page reload", async () => {
    await renderDashboard();

    serverMatch = {
      ...liveMatch,
      status: "finalized",
      home_score: { regulation: 2 },
      away_score: { regulation: 1 },
    };
    await waitForNextPoll();

    expect(screen.getByText("2 – 1")).toBeInTheDocument();
  });

  test("keeps showing the matches when a refresh fails", async () => {
    await renderDashboard();

    vi.mocked(fetchEditionMatches).mockRejectedValue(new Error("Uten nett"));
    await waitForNextPoll();

    expect(vi.mocked(fetchEditionMatches).mock.calls.length).toBeGreaterThan(1);
    expect(screen.getByRole("button", { name: "Rediger" })).toBeInTheDocument();
    expect(screen.queryByText("Uten nett")).toBeNull();
  });

  test("an open editor without changes follows the stored result", async () => {
    await renderDashboard();
    const homeInput = await openEditor();

    serverMatch = { ...liveMatch, home_score: { regulation: 1 } };
    await waitForNextPoll();

    expect(homeInput).toHaveValue(1);
  });

  test("an open editor keeps unsaved input and sends only what was changed", async () => {
    await renderDashboard();
    const homeInput = await openEditor();
    fireEvent.change(homeInput, { target: { value: "3" } });

    // Meanwhile another device assigns the home team and moves the match.
    serverMatch = {
      ...liveMatch,
      home_entry_id: "entry-1",
      home_entry_name: "Team A",
      kickoff_at: "2026-12-30T11:00:00.000Z",
    };
    await waitForNextPoll();
    expect(homeInput).toHaveValue(3);

    saveEditor();
    await waitFor(() => expect(updateMatch).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toEqual({
      score: { home: { regulation: 3 }, away: { regulation: 0 } },
      expected: {
        status: "in_progress",
        home_score: { regulation: 0, extra_time: null, penalties: null },
        away_score: { regulation: 0, extra_time: null, penalties: null },
      },
    });

    // The saved match becomes the new starting point for the open editor.
    await waitForNextPoll();
    expect(homeInput).toHaveValue(3);
    fireEvent.click(screen.getByRole("button", { name: "Fullført" }));
    saveEditor();
    await waitFor(() => expect(updateMatch).toHaveBeenCalledTimes(2));
    expect(lastPayload()).toEqual({
      status: "finalized",
      expected: {
        status: "in_progress",
        home_score: { regulation: 3, extra_time: null, penalties: null },
        away_score: { regulation: 0, extra_time: null, penalties: null },
      },
    });
  });

  test("reloads the match when the API reports a conflict", async () => {
    await renderDashboard();
    const homeInput = await openEditor();
    fireEvent.change(homeInput, { target: { value: "1" } });

    serverMatch = {
      ...liveMatch,
      home_score: { regulation: 2 },
      away_score: { regulation: 1 },
    };
    vi.mocked(updateMatch).mockRejectedValueOnce(
      createProblem({
        type: "https://tournament.app/problems/matches/conflict",
        title: "Kampen er endret på en annen enhet",
        status: 409,
        detail: "Kontroller resultatet og prøv igjen.",
      }),
    );
    saveEditor();

    await waitFor(() => expect(homeInput).toHaveValue(2));
    expect(toast.error).toHaveBeenCalledWith(
      "Kampen er endret på en annen enhet",
      expect.objectContaining({
        description: "Kontroller resultatet og prøv igjen.",
      }),
    );

    // Saving again is now based on the stored result.
    fireEvent.change(homeInput, { target: { value: "3" } });
    saveEditor();
    await waitFor(() => expect(updateMatch).toHaveBeenCalledTimes(2));
    expect(lastPayload()?.expected).toEqual({
      status: "in_progress",
      home_score: { regulation: 2, extra_time: null, penalties: null },
      away_score: { regulation: 1, extra_time: null, penalties: null },
    });
  });

  describe("with goals and cards", () => {
    type MatchEvent = NonNullable<Match["events"]>[number];
    let serverEvents: MatchEvent[];

    function createEvent(overrides: Partial<MatchEvent>): MatchEvent {
      return {
        id: crypto.randomUUID(),
        match_id: liveMatch.id,
        team_side: "home",
        event_type: "goal",
        minute: 0,
        stoppage_time: null,
        squad_member_id: null,
        ...overrides,
      };
    }

    function addGoal(teamName: string, minute: string) {
      fireEvent.click(screen.getByRole("button", { name: `Mål ${teamName}` }));
      const input = screen.getAllByLabelText("Minutt").at(-1) as HTMLElement;
      fireEvent.change(input, { target: { value: minute } });
    }

    function shownMinutes() {
      return screen
        .queryAllByLabelText<HTMLInputElement>("Minutt")
        .map((input) => input.value);
    }

    beforeEach(() => {
      serverEvents = [];
      serverMatch = {
        ...liveMatch,
        home_entry_id: "entry-a",
        away_entry_id: "entry-b",
      };
      vi.mocked(fetchMatch).mockImplementation(async () => ({
        ...serverMatch,
        events: serverEvents,
      }));
      // The same rule as the API: events must match what the change is based on.
      const toKey = (events: Array<Partial<MatchEvent>> = []) =>
        JSON.stringify(
          events.map((event) => [event.team_side, event.minute]).sort(),
        );
      vi.mocked(updateMatch).mockImplementation(async (_matchId, payload) => {
        if (payload.events) {
          if (toKey(payload.expected?.events) !== toKey(serverEvents)) {
            throw createProblem({
              type: MATCH_EVENTS_CONFLICT_TYPE,
              title: "Målscorere eller kort er endret på en annen enhet",
              status: 409,
              detail: "Kampen ble ikke lagret.",
            });
          }
          serverEvents = payload.events.map((event) =>
            createEvent(event as Partial<MatchEvent>),
          );
        }
        serverMatch = {
          ...serverMatch,
          home_score: payload.score?.home ?? serverMatch.home_score,
        };
        return { ...serverMatch, events: serverEvents };
      });
    });

    test("keeps the goals from both devices when they save the same match", async () => {
      await renderDashboard();
      await openEditor();
      await screen.findByText(/Ingen hendelser registrert/);
      addGoal("Team A", "12");

      serverEvents = [createEvent({ team_side: "away", minute: 5 })];
      fireEvent.click(
        screen.getByRole("button", { name: "Lagre hendelser nå" }),
      );

      await screen.findByText(/Hendelsene ble endret på en annen enhet/);
      expect(lastPayload()?.expected?.events).toEqual([]);
      expect(shownMinutes()).toEqual(["5", "12"]);
      expect(serverEvents).toHaveLength(1);

      fireEvent.click(
        screen.getByRole("button", { name: "Lagre hendelser nå" }),
      );
      await waitFor(() => expect(serverEvents).toHaveLength(2));
      expect(serverEvents.map((event) => event.minute)).toEqual([5, 12]);
      await waitFor(() =>
        expect(
          screen.queryByText(/Hendelsene ble endret på en annen enhet/),
        ).toBeNull(),
      );
    });

    test("keeps an unsaved score when only the events have changed", async () => {
      await renderDashboard();
      const homeInput = await openEditor();
      await screen.findByText(/Ingen hendelser registrert/);
      fireEvent.change(homeInput, { target: { value: "1" } });
      addGoal("Team A", "12");

      serverEvents = [createEvent({ event_type: "yellow_card", minute: 5 })];
      saveEditor();

      await screen.findByText(/Hendelsene ble endret på en annen enhet/);
      expect(homeInput).toHaveValue(1);

      saveEditor();
      await waitFor(() => expect(serverEvents).toHaveLength(2));
      expect(serverMatch.home_score?.regulation).toBe(1);
    });
  });
});
