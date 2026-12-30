import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type {
  ScoreboardData,
  ScoreboardMatch,
} from "@/modules/public/scoreboard-types";
import { HarryLayer } from "@/ui/components/scoreboard/harry/harry-layer";
import { parseHarryMode } from "@/ui/components/scoreboard/harry/harry-mode";
import {
  countGoals,
  detectGoals,
  GOAL_CELEBRATION_MS,
} from "@/ui/components/scoreboard/harry/use-goal-celebration";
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
    layer: () => container.querySelector(".harry-layer"),
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("parseHarryMode", () => {
  test.each(["1", "true", "ja", " JA "])("%j turns it on", (value) => {
    expect(parseHarryMode(value)).toBe(true);
  });

  test.each([null, undefined, "", "0", "false", "nei", "2", "harry"])(
    "%j leaves it off",
    (value) => {
      expect(parseHarryMode(value)).toBe(false);
    },
  );
});

describe("scoreboard with ?harry=", () => {
  test.each(["", "mode=screen", "harry=0", "harry=tull&mode=screen"])(
    "is unchanged with %j",
    async (search) => {
      const { root, layer } = renderScoreboard(search);
      // Give a wrongly started import time to show up
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

      expect(root).not.toHaveAttribute("data-harry");
      expect(layer()).toBeNull();
      expect(screen.getByLabelText("Velg temakilde")).toBeInTheDocument();
    },
  );

  test("decorates the public view", async () => {
    const { root, layer } = renderScoreboard("harry=1");

    await waitFor(() => expect(layer()).toBeInTheDocument());
    expect(root).toHaveAttribute("data-harry", "landing");
    expect(screen.getByText("Kampoversikt")).toBeInTheDocument();
  });

  test("combines with the big screen, whatever theme is stored", async () => {
    window.localStorage.setItem("scoreboard-theme-source", "competition");
    window.localStorage.setItem("scoreboard-season-theme", "summer");
    const { root, layer } = renderScoreboard(
      "theme=winter&mode=screen&harry=1",
    );

    await waitFor(() => expect(layer()).toBeInTheDocument());
    await waitFor(() => expect(root).toHaveAttribute("data-harry", "screen"));
    expect(root?.querySelector(".scoreboard-snow--christmas")).not.toBeNull();
    // The viewer's own choice is still there when harry mode is gone
    expect(window.localStorage.getItem("scoreboard-season-theme")).toBe(
      "summer",
    );
  });

  test("hides the decorations from screen readers", async () => {
    const { layer } = renderScoreboard("harry=1");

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
      <HarryLayer
        matches={[createMatch(0, 0), other(0)]}
        entryNames={noNames}
      />,
    );
    expect(screen.queryByText(/^Mål for/u)).toBeNull();

    rerender(
      <HarryLayer
        matches={[createMatch(1, 0), other(1)]}
        entryNames={noNames}
      />,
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
