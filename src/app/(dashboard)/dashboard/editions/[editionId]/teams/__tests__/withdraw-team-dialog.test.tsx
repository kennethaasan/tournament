import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type EntryWithdrawalMatch,
  fetchEntryWithdrawal,
  withdrawEntry,
} from "@/lib/api/entries-client";
import { createProblem } from "@/lib/errors/problem";
import { WithdrawTeamDialog } from "../withdraw-team-dialog";

vi.mock("@/lib/api/entries-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/entries-client")>()),
  fetchEntryWithdrawal: vi.fn(),
  withdrawEntry: vi.fn(),
}));

const mockFetch = vi.mocked(fetchEntryWithdrawal);
const mockWithdraw = vi.mocked(withdrawEntry);

function createMatch(
  overrides: Partial<EntryWithdrawalMatch>,
): EntryWithdrawalMatch {
  return {
    id: "unplayed",
    code: null,
    group_code: "A",
    venue_name: "Bane 1",
    kickoff_at: "2026-12-30T10:00:00.000Z",
    status: "scheduled",
    home_name: "Leaving",
    away_name: "North",
    home_score: 0,
    away_score: 0,
    event_count: 0,
    allowed_actions: ["delete_unplayed"],
    opponent_name: "North",
    opponent_emails: ["north@example.com"],
    ...overrides,
  };
}

const PLAYED_MATCH = createMatch({
  id: "played",
  status: "finalized",
  away_name: "South",
  home_score: 1,
  away_score: 2,
  allowed_actions: ["keep", "delete_played"],
  opponent_name: "South",
  opponent_emails: ["south@example.com"],
});

const onClose = vi.fn();

function renderDialog(matches: EntryWithdrawalMatch[]) {
  mockFetch.mockResolvedValue({
    entry_id: "entry-1",
    team_name: "Leaving",
    matches,
    notification: { subject: "Leaving har trukket seg", message: "Hei!" },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WithdrawTeamDialog
        editionId="edition-1"
        entryId="entry-1"
        teamName="Leaving"
        onClose={onClose}
      />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  mockWithdraw.mockResolvedValue({
    entry: {
      id: "entry-1",
      team_id: "team-1",
      edition_id: "edition-1",
      status: "withdrawn",
    },
    emails: null,
  });
});

describe("WithdrawTeamDialog", () => {
  test("keeps played matches and sends no email by default", async () => {
    renderDialog([createMatch({}), PLAYED_MATCH]);

    expect(await screen.findByText("Leaving – North")).toBeVisible();
    expect(screen.getByText(/Fullført · 1–2/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Trekk laget" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockWithdraw).toHaveBeenCalledWith("entry-1", {
      matches: [
        { match_id: "unplayed", action: "delete_unplayed" },
        { match_id: "played", action: "keep" },
      ],
    });
  });

  test("sends the edited text only after opting in", async () => {
    renderDialog([createMatch({}), PLAYED_MATCH]);

    const optIn = await screen.findByRole("checkbox", {
      name: "Send e-post til motstanderne",
    });
    expect(screen.queryByLabelText("Melding")).not.toBeInTheDocument();
    fireEvent.click(optIn);
    expect(screen.getByText("Sendes til north@example.com.")).toBeVisible();

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Slett Leaving – South" }),
    );
    expect(
      screen.getByText("Sendes til north@example.com, south@example.com."),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("Melding"), {
      target: { value: "Ny tekst" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Trekk laget og send e-post" }),
    );

    await waitFor(() =>
      expect(mockWithdraw).toHaveBeenCalledWith("entry-1", {
        matches: [
          { match_id: "unplayed", action: "delete_unplayed" },
          { match_id: "played", action: "delete_played" },
        ],
        notification: {
          subject: "Leaving har trukket seg",
          message: "Ny tekst",
        },
      }),
    );
  });

  test("names opponents that cannot be reached by email", async () => {
    renderDialog([createMatch({ opponent_emails: [] })]);

    expect(
      await screen.findByText(/Mangler e-postadresse: North\./),
    ).toBeVisible();
    expect(
      screen.getByRole("checkbox", { name: "Send e-post til motstanderne" }),
    ).toBeDisabled();
  });

  test("shows the matches again when they have changed", async () => {
    renderDialog([createMatch({})]);
    mockWithdraw.mockRejectedValue(
      createProblem({
        type: "https://tournament.app/problems/entry-withdrawal-conflict",
        title: "Kampene er endret",
        status: 409,
        detail: "Se over kampene på nytt.",
      }),
    );
    const submit = await screen.findByRole("button", { name: "Trekk laget" });
    mockFetch.mockResolvedValue({
      entry_id: "entry-1",
      team_name: "Leaving",
      matches: [PLAYED_MATCH],
      notification: { subject: "Emne", message: "Hei!" },
    });
    fireEvent.click(submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Se over kampene på nytt.",
    );
    expect(await screen.findByText(/Du må velge: 1 kamp/)).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });
});
