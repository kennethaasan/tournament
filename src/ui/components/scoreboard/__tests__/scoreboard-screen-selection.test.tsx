import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { ScreenLayout } from "@/ui/components/scoreboard/scoreboard-screen";
import type { ScoreboardMatch } from "@/ui/components/scoreboard/scoreboard-ui-types";

afterEach(() => {
  cleanup();
});

const GROUP_MATCH_COUNT = 32;
const KNOCKOUT_CODES = [
  "Kvartfinale 1",
  "Kvartfinale 2",
  "Kvartfinale 3",
  "Kvartfinale 4",
  "Semifinale 1",
  "Semifinale 2",
  "Finale",
];
const FIRST_KICKOFF = new Date("2026-12-30T09:30:00Z").getTime();
const SLOT_MS = 15 * 60 * 1000;

/**
 * A tournament day with 39 matches on two courts, a kickoff every 15 minutes.
 * The first `finalized` matches are played and the next `live` are in progress.
 */
function createMatchDay({
  finalized = 0,
  live = 0,
}: {
  finalized?: number;
  live?: number;
} = {}): ScoreboardMatch[] {
  return Array.from(
    { length: GROUP_MATCH_COUNT + KNOCKOUT_CODES.length },
    (_, index) => {
      const number = index + 1;
      const isPlayed = index < finalized;
      const isLive = !isPlayed && index < finalized + live;

      return {
        id: `match-${number}`,
        status: isPlayed ? "finalized" : isLive ? "in_progress" : "scheduled",
        kickoffAt: new Date(FIRST_KICKOFF + Math.floor(index / 2) * SLOT_MS),
        code: KNOCKOUT_CODES[index - GROUP_MATCH_COUNT] ?? null,
        groupCode:
          index < GROUP_MATCH_COUNT
            ? (["A", "B", "C", "D"][index % 4] ?? null)
            : null,
        venueName: index % 2 === 0 ? "1" : "2",
        home: { entryId: null, name: `Hjemme ${number}`, score: 0 },
        away: { entryId: null, name: `Borte ${number}`, score: 0 },
      } satisfies ScoreboardMatch;
    },
  );
}

function renderScreen(matches: ScoreboardMatch[], overlayText = "") {
  render(
    <ScreenLayout
      overlayText={overlayText}
      hasHighlight={overlayText.length > 0}
      highlightAnimating={false}
      showTopScorers={false}
      // The API returns matches ordered by status, not by kickoff
      matches={[...matches].reverse()}
      standings={[]}
      tables={[]}
      scorers={[]}
      entryNames={new Map()}
    />,
  );
}

/** Match numbers in the table under a heading, in the order they are shown. */
function listedMatches(heading: RegExp): number[] {
  const section = screen
    .getByRole("heading", { name: heading })
    .closest("section");
  if (!section) {
    throw new Error(`No section found for heading ${heading}`);
  }
  return within(section)
    .getAllByText(/^Hjemme \d+$/)
    .map((cell) => Number(cell.textContent?.replace("Hjemme ", "")));
}

function liveMatches(): number[] {
  return screen.queryAllByRole("article").map((card) =>
    Number(
      within(card)
        .getByText(/^Hjemme \d+$/)
        .textContent?.replace("Hjemme ", ""),
    ),
  );
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

describe("ScreenLayout match selection", () => {
  test("limits a full day of scheduled matches to the next ones", () => {
    renderScreen(createMatchDay());

    expect(
      screen.getByRole("heading", { name: "Neste kamper (20 av 39)" }),
    ).toBeInTheDocument();
    expect(listedMatches(/Neste kamper/)).toEqual(range(1, 20));
    expect(liveMatches()).toEqual([]);
    expect(
      screen.queryByRole("heading", { name: "Siste resultater" }),
    ).not.toBeInTheDocument();
  });

  test("shows live matches, the next hour and the latest results mid-day", () => {
    renderScreen(createMatchDay({ finalized: 16, live: 2 }));

    expect(liveMatches()).toEqual([17, 18]);
    // Ten matches on two courts cover more than an hour
    expect(listedMatches(/Neste kamper/)).toEqual(range(19, 28));
    // Newest first, court 1 before court 2
    expect(listedMatches(/Siste resultater/)).toEqual([15, 16, 13, 14]);
  });

  test("shows live matches only as cards, with court and group", () => {
    renderScreen(createMatchDay({ finalized: 16, live: 2 }));

    expect(screen.getAllByText("Hjemme 17")).toHaveLength(1);
    expect(screen.getByText("Bane 1 · 12:30 · Gruppe A")).toBeInTheDocument();
    expect(screen.getByText("Bane 2 · 12:30 · Gruppe B")).toBeInTheDocument();
  });

  test("shows every remaining knockout match, including the final", () => {
    renderScreen(createMatchDay({ finalized: GROUP_MATCH_COUNT }));

    expect(listedMatches(/^Neste kamper$/)).toEqual(range(33, 39));
    expect(screen.getByRole("cell", { name: "Finale" })).toBeInTheDocument();
    expect(listedMatches(/Siste resultater/)).toHaveLength(11);
  });

  test("keeps the final visible when live matches and a banner take space", () => {
    const matches = createMatchDay({ finalized: GROUP_MATCH_COUNT, live: 2 });
    const withOpenDisputes = matches.map((match, index) =>
      index < 4 ? { ...match, status: "disputed" as const } : match,
    );
    renderScreen(withOpenDisputes, "Premieutdeling etter finalen");

    expect(liveMatches()).toHaveLength(6);
    expect(screen.getByRole("cell", { name: "Finale" })).toBeInTheDocument();
  });

  test("shows the live final with the latest results", () => {
    renderScreen(createMatchDay({ finalized: 38, live: 1 }));

    expect(liveMatches()).toEqual([39]);
    expect(
      screen.queryByRole("heading", { name: /Neste kamper/ }),
    ).not.toBeInTheDocument();
    expect(listedMatches(/Siste resultater/).slice(0, 2)).toEqual([37, 38]);
  });

  test("starts the results with the final when the day is over", () => {
    renderScreen(createMatchDay({ finalized: 39 }));

    expect(listedMatches(/Siste resultater/)).toEqual([
      39, 37, 38, 35, 36, 33, 34, 31, 32, 29, 30, 27, 28, 25, 26, 23, 24, 21,
      22, 19,
    ]);
  });

  test("gives up rows for the banner and does not repeat it on live cards", () => {
    const matches = createMatchDay({ finalized: 16, live: 2 }).map((match) => ({
      ...match,
      highlight: "Kiosken er åpen",
    }));
    renderScreen(matches, "Kiosken er åpen");

    expect(listedMatches(/Neste kamper/)).toEqual(range(19, 26));
    expect(screen.getAllByText("Kiosken er åpen")).toHaveLength(1);
  });

  test("replaces the match and court columns with labels on narrow screens", () => {
    renderScreen(createMatchDay().slice(0, 1));

    const timeCell = screen.getByRole("cell", { name: /10:30/ });
    expect(timeCell).toHaveTextContent(/10:30.*Bane 1.*Gruppe A/);
    expect(screen.getByText("Bane 1")).toHaveClass("md:hidden");
    expect(screen.getByText("Gruppe A")).toHaveClass("md:hidden");
    for (const name of ["Kamp", "Arena"]) {
      expect(screen.getByRole("columnheader", { name })).toHaveClass(
        "hidden",
        "md:table-cell",
      );
    }
    for (const name of ["A", "1"]) {
      expect(screen.getByRole("cell", { name })).toHaveClass(
        "hidden",
        "md:table-cell",
      );
    }
  });

  test("shows penalties next to each team's score on the live card", () => {
    const [match] = createMatchDay({ live: 1 });
    if (!match) {
      throw new Error("Expected a match");
    }
    renderScreen([
      {
        ...match,
        home: { ...match.home, score: 2, penalties: 4 },
        away: { ...match.away, score: 2, penalties: 3 },
      },
    ]);

    const card = screen.getByRole("article");
    expect(within(card).getByText("(4)")).toBeInTheDocument();
    expect(within(card).getByText("(3)")).toBeInTheDocument();
    expect(within(card).getByText("2 – 2 (ESP) 4–3 str.")).toBeInTheDocument();
  });
});
