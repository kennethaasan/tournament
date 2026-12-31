import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import type {
  ScoreboardMatch,
  ScoreboardStanding,
} from "@/modules/public/scoreboard-types";
import {
  JulemodusScreen,
  type JulemodusScreenProps,
} from "@/ui/components/scoreboard/julemodus/julemodus-screen";

function createMatch(overrides: Partial<ScoreboardMatch>): ScoreboardMatch {
  return {
    id: "match",
    status: "scheduled",
    kickoffAt: new Date("2026-12-30T10:00:00Z"),
    groupCode: "A",
    venueName: "2",
    home: { entryId: "home", name: "Nissefoss", score: 0 },
    away: { entryId: "away", name: "Team Pepperkake&Kakao", score: 0 },
    ...overrides,
  };
}

const standing: ScoreboardStanding = {
  entryId: "home",
  position: 1,
  played: 3,
  won: 3,
  drawn: 0,
  lost: 0,
  goalsFor: 9,
  goalsAgainst: 2,
  goalDifference: 7,
  points: 9,
  fairPlayScore: null,
};

function renderScreen(props: Partial<JulemodusScreenProps>) {
  return render(
    <JulemodusScreen
      title="Nissecupen 2026"
      timeZone="Europe/Oslo"
      matches={[]}
      standings={[]}
      tables={[
        {
          groupId: "a",
          groupCode: "A",
          groupName: null,
          standings: [standing],
        },
      ]}
      scorers={[
        {
          personId: "person",
          entryId: "home",
          name: "Nils Nissehue",
          goals: 7,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
        },
      ]}
      entryNames={new Map([["home", "Nissefoss"]])}
      overlayText=""
      hasHighlight={false}
      highlightAnimating={false}
      showTopScorers
      {...props}
    />,
  );
}

const region = (name: string) => within(screen.getByRole("region", { name }));

afterEach(cleanup);

describe("JulemodusScreen", () => {
  test("shows everything at once during the group stage", () => {
    renderScreen({
      matches: [
        createMatch({ id: "live", status: "in_progress" }),
        createMatch({ id: "next" }),
        createMatch({
          id: "played",
          status: "finalized",
          home: { entryId: "home", name: "Nissefoss", score: 3 },
        }),
      ],
    });

    expect(
      region("Live nå").getByText("Bane 2", { exact: false }),
    ).toBeVisible();
    const next = region("Neste kamper");
    expect(next.getByText("11:00")).toBeInTheDocument();
    expect(next.getByText("Bane 2")).toBeInTheDocument();
    expect(next.getByText("Team Pepperkake&Kakao")).toBeInTheDocument();
    expect(
      region("Siste resultater").getByText(/3\s*–\s*0/u),
    ).toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveTextContent("Nissefoss");
    expect(
      region("Toppscorere").getByText("Nils Nissehue"),
    ).toBeInTheDocument();
  });

  test("names the champion after the final", () => {
    renderScreen({
      matches: [
        createMatch({ id: "group", status: "finalized" }),
        createMatch({
          id: "final",
          status: "finalized",
          code: "Finale",
          groupCode: null,
          home: { entryId: "home", name: "Nissefoss", score: 1, penalties: 4 },
          away: { entryId: "away", name: "Glitterdal", score: 1, penalties: 3 },
        }),
      ],
    });

    expect(screen.getByText(/Cupmester: Nissefoss!/u)).toBeInTheDocument();
    expect(region("Sluttspill").getByText("(4)")).toBeInTheDocument();
  });

  test("lets the organiser's message replace the jokes", () => {
    renderScreen({
      overlayText: "Premieutdeling klokka 16:30",
      hasHighlight: true,
    });

    expect(screen.getByText("Premieutdeling klokka 16:30")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(screen.queryByText("Nissene har tatt over tavla!")).toBeNull();
  });
});
