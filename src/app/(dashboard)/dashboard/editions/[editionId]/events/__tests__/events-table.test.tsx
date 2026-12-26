import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { type EditionEventListItem, EditionEventsTable } from "../events-table";

const sampleEvents: EditionEventListItem[] = [
  {
    id: "evt-1",
    matchId: "match-1",
    eventType: "goal",
    eventLabel: "Mål",
    createdAtLabel: "1. des., 18:10",
    matchLabel: "Vanvik – Nidaros",
    matchMeta: "K1",
    teamName: "Vanvik",
    playerName: "Ola Nordmann",
    minuteLabel: "12'",
  },
  {
    id: "evt-2",
    matchId: "match-2",
    eventType: "yellow_card",
    eventLabel: "Gult kort",
    createdAtLabel: "1. des., 18:22",
    matchLabel: "Ranheim – Strindheim",
    matchMeta: "K2",
    teamName: "Strindheim",
    playerName: "Kari Hansen",
    minuteLabel: "24'",
  },
];

describe("EditionEventsTable", () => {
  afterEach(() => {
    cleanup();
  });

  test("filters events by type pill and search query, and links directly to the match", () => {
    render(<EditionEventsTable editionId="ed-1" events={sampleEvents} />);

    expect(screen.getByText("Ola Nordmann")).toBeInTheDocument();
    expect(screen.getByText("Kari Hansen")).toBeInTheDocument();

    const openLinks = screen.getAllByRole("link", { name: /Åpne kamp/i });
    expect(openLinks[0]).toHaveAttribute(
      "href",
      "/dashboard/editions/ed-1/results?match=match-1",
    );

    // Filter by Gult kort
    fireEvent.click(screen.getByRole("button", { name: /Gult kort/i }));
    expect(screen.queryByText("Ola Nordmann")).toBeNull();
    expect(screen.getByText("Kari Hansen")).toBeInTheDocument();

    // Reset to Alle and filter by search query
    fireEvent.click(screen.getByRole("button", { name: /^Alle/i }));
    fireEvent.change(screen.getByLabelText("Søk i hendelser"), {
      target: { value: "Vanvik" },
    });
    expect(screen.getByText("Ola Nordmann")).toBeInTheDocument();
    expect(screen.queryByText("Kari Hansen")).toBeNull();
  });
});
