import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { importSquadMembers } from "@/lib/api/squads-client";
import { createProblem } from "@/lib/errors/problem";
import { PlayerListDialog } from "../player-list-dialog";

vi.mock("@/lib/api/squads-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/squads-client")>()),
  importSquadMembers: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const importMock = vi.mocked(importSquadMembers);

function openPreview(text: string, canModifyExisting = true) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlayerListDialog
        squadId="squad-1"
        teamId="team-1"
        teamName="Testlaget"
        squad={[
          {
            memberId: "m1",
            membershipId: "s1",
            name: "Ola Nordmann",
            jerseyNumber: 7,
            eventCount: 2,
          },
        ]}
        roster={[]}
        canModifyExisting={canModifyExisting}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Lim inn spillerliste" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Spillere" }), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Se over listen" }));
}

function saveButton() {
  return screen.getByRole<HTMLButtonElement>("button", {
    name: "Lagre listen",
  });
}

beforeEach(() => {
  importMock.mockReset();
  importMock.mockResolvedValue({ added: 1, updated: 0, removed: 0 });
});

afterEach(cleanup);

describe("PlayerListDialog", () => {
  test("saves the list after duplicate numbers are corrected", async () => {
    openPreview("10 Kari Hansen\n10 Per Olsen");

    expect(saveButton().disabled).toBe(true);
    fireEvent.change(
      screen.getByRole("textbox", { name: "Draktnummer, linje 2" }),
      { target: { value: "11" } },
    );
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());

    await waitFor(() => expect(importMock).toHaveBeenCalledTimes(1));
    expect(importMock).toHaveBeenCalledWith("squad-1", {
      players: [
        {
          person: { first_name: "Kari", last_name: "Hansen" },
          jersey_number: 10,
        },
        {
          person: { first_name: "Per", last_name: "Olsen" },
          jersey_number: 11,
        },
      ],
      remove: [],
    });
  });

  test("warns about goals and cards, and removes only when ticked", async () => {
    openPreview("10 Kari Hansen");

    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", {
      name: "Fjern #7 Ola Nordmann",
    });
    expect(checkbox.checked).toBe(false);
    expect(screen.getByText(/Registrert på 2 hendelser/)).toBeTruthy();
    fireEvent.click(checkbox);
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(importMock.mock.lastCall?.[1].remove).toEqual([
        { member_id: "m1", confirm_events: true },
      ]),
    );
  });

  test("keeps the list and explains a conflict", async () => {
    importMock.mockRejectedValue(
      createProblem({
        type: "https://tournament.app/problems/squad-list/changed",
        title: "Spillerlisten er ikke lagret",
        status: 409,
        detail: "Se over listen på nytt.",
      }),
    );
    openPreview("10 Kari Hansen");
    fireEvent.click(saveButton());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Se over listen på nytt.",
    );
    expect(
      screen.getByRole<HTMLInputElement>("textbox", {
        name: "Fornavn, linje 1",
      }).value,
    ).toBe("Kari");
  });

  test("does not offer removal when existing players are locked", () => {
    openPreview("9 Ola Nordmann\n10 Kari Hansen", false);
    expect(
      screen.getByRole<HTMLInputElement>("textbox", {
        name: "Draktnummer, linje 1",
      }).disabled,
    ).toBe(true);
    cleanup();

    openPreview("10 Kari Hansen", false);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
