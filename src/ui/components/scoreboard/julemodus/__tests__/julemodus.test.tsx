import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type {
  ScoreboardData,
  ScoreboardMatch,
} from "@/modules/public/scoreboard-types";
import { JulemodusPublic } from "@/ui/components/scoreboard/julemodus/julemodus-public";
import {
  countGoals,
  detectGoals,
  GOAL_CELEBRATION_MS,
} from "@/ui/components/scoreboard/julemodus/use-goal-celebration";
import { ScoreboardScreen } from "@/ui/components/scoreboard/scoreboard-layout";

let query = "";

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(query),
}));

vi.mock("@/ui/hooks/useScoreboardPoll", () => ({
  useScoreboardPoll: ({ initialData }: { initialData: ScoreboardData }) => ({
    data: initialData,
    dataUpdatedAt: 0,
  }),
}));

function createMatch(
  home: number,
  away: number,
  overrides: Partial<ScoreboardMatch> = {},
): ScoreboardMatch {
  return {
    id: "match-1",
    status: "in_progress",
    kickoffAt: new Date("2026-12-30T10:00:00Z"),
    home: { entryId: "home", name: "Nissefoss", score: home },
    away: { entryId: "away", name: "Glitterdal", score: away },
    ...overrides,
  };
}

const noNames = new Map<string, string>();

function createData(): ScoreboardData {
  return {
    edition: {
      id: "edition",
      competitionId: "competition",
      competitionSlug: "nissecup",
      competitionName: "Nissecupen",
      label: "2026",
      slug: "2026",
      status: "published",
      format: "round_robin",
      timezone: "Europe/Oslo",
      publishedAt: null,
      registrationWindow: { opensAt: null, closesAt: null },
      scoreboardRotationSeconds: 5,
      scoreboardTheme: {
        primaryColor: "#0B1F3A",
        secondaryColor: "#F2F4FF",
        backgroundImageUrl: null,
      },
    },
    matches: [createMatch(1, 0)],
    standings: [],
    tables: [],
    topScorers: [],
    rotation: ["live_matches", "standings"],
    overlayMessage: null,
    entries: [],
  };
}

/** Renders the scoreboard the way the page does with this address. */
function renderScoreboard(search: string) {
  query = search;
  window.history.replaceState(null, "", `/scoreboard?${search}`);
  const { container } = render(
    <ScoreboardScreen
      initialData={createData()}
      competitionSlug="nissecup"
      editionSlug="2026"
    />,
  );
  return {
    root: container.querySelector(".scoreboard-root"),
    layer: () => container.querySelector(".xmas-layer"),
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the Jul theme", () => {
  test.each([
    ["another season is chosen", "season", "summer"],
    ["the competition's own colours are chosen", "competition", "christmas"],
  ])("leaves the scoreboard alone when %s", async (_name, source, season) => {
    window.localStorage.setItem("scoreboard-theme-source", source);
    window.localStorage.setItem("scoreboard-season-theme", season);
    const { root, layer } = renderScoreboard("");

    await waitFor(() => expect(root).not.toHaveAttribute("data-julemodus"));
    expect(layer()).toBeNull();
  });

  test.each([
    ["2026-12-01T12:00:00Z", true],
    ["2026-11-30T12:00:00Z", false],
    ["2027-01-02T12:00:00Z", false],
  ])("comes by itself in December: %s", (now, expected) => {
    vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
    const { root } = renderScoreboard("");

    expect(root?.hasAttribute("data-julemodus")).toBe(expected);
  });

  test("decorates the public view", async () => {
    const { root, layer } = renderScoreboard("theme=jul");

    await waitFor(() => expect(layer()).toBeInTheDocument());
    expect(root).toHaveAttribute("data-julemodus", "landing");
    expect(screen.getByText("Kampoversikt")).toBeInTheDocument();
    expect(screen.getByLabelText("Velg sesongtema")).toHaveValue("christmas");
  });

  test("has a big screen of its own", async () => {
    const { root } = renderScoreboard("theme=jul&mode=screen");

    expect(
      await screen.findByRole("heading", { name: "Nissecupen 2026" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(root?.querySelector(".xmas-screen")).toBeInTheDocument(),
    );
    expect(root).toHaveAttribute("data-julemodus", "screen");
    expect(screen.getByRole("region", { name: "Live nå" })).toHaveTextContent(
      "Nissefoss1Glitterdal0",
    );
  });

  test("hides the decorations from screen readers", async () => {
    const { layer } = renderScoreboard("theme=jul");

    await waitFor(() => expect(layer()).toBeInTheDocument());
    expect(layer()).toHaveAttribute("aria-hidden", "true");
  });
});

describe("detectGoals", () => {
  const before = countGoals([createMatch(1, 0)]);

  test("finds the scoring team and the new result", () => {
    const names = new Map([["away", "Glitterdal FK"]]);

    expect(detectGoals(before, [createMatch(1, 1)], names)).toEqual([
      expect.objectContaining({
        team: "Glitterdal FK",
        result: "Nissefoss 1 – 1 Glitterdal FK",
      }),
    ]);
  });

  test("counts goals in extra time", () => {
    const match = createMatch(1, 0, {
      home: { entryId: "home", name: "Nissefoss", score: 1, extraTime: 1 },
    });

    expect(detectGoals(before, [match], noNames)).toHaveLength(1);
  });

  test.each([
    ["nothing happened", createMatch(1, 0)],
    ["a goal was taken back", createMatch(0, 0)],
    ["the result was typed in", createMatch(4, 0, { status: "finalized" })],
    ["the result is disputed", createMatch(2, 0, { status: "disputed" })],
    ["the match is new to us", createMatch(3, 0, { id: "match-2" })],
    [
      "penalties are taken",
      createMatch(1, 0, {
        home: { entryId: "home", name: "Nissefoss", score: 1, penalties: 3 },
      }),
    ],
  ])("stays quiet when %s", (_reason, match) => {
    expect(detectGoals(before, [match], noNames)).toEqual([]);
  });
});

describe("goal celebration", () => {
  test("starts on a goal, takes turns and stops by itself", () => {
    vi.useFakeTimers();
    const other = (goals: number) =>
      createMatch(goals, 0, {
        id: "match-2",
        home: { entryId: null, name: "Tinselvik", score: goals },
      });
    const { rerender, unmount } = render(
      <JulemodusPublic
        matches={[createMatch(0, 0), other(0)]}
        entryNames={noNames}
      >
        Kamper
      </JulemodusPublic>,
    );
    expect(screen.queryByText(/^Mål for/u)).toBeNull();

    rerender(
      <JulemodusPublic
        matches={[createMatch(1, 0), other(1)]}
        entryNames={noNames}
      >
        Kamper
      </JulemodusPublic>,
    );
    expect(screen.getByText("Mål for Nissefoss!")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(GOAL_CELEBRATION_MS));
    expect(screen.getByText("Mål for Tinselvik!")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(GOAL_CELEBRATION_MS));
    expect(screen.queryByText(/^Mål for/u)).toBeNull();

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
