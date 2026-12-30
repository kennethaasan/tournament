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
  type EntryPayment,
  type EntryReview,
  fetchEditionEntries,
  markEntryPayment,
} from "@/lib/api/entries-client";
import { EditionTeamsDashboard } from "../teams-dashboard";

vi.mock("@/lib/api/entries-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/entries-client")>()),
  fetchEditionEntries: vi.fn(),
  markEntryPayment: vi.fn(),
}));
vi.mock("../../edition-dashboard", () => ({ EditionHeader: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const NOT_PAID: EntryPayment = {
  is_paid: false,
  marked_at: null,
  marked_by_name: null,
};
const PAID: EntryPayment = {
  is_paid: true,
  marked_at: "2026-12-30T09:15:00.000Z",
  marked_by_name: "Admin A",
};

function createEntry(name: string, payment?: EntryPayment): EntryReview {
  return {
    entry: {
      id: `entry-${name}`,
      team_id: name,
      edition_id: "edition-1",
      status: "approved",
    },
    team: { id: name, name, slug: name.toLowerCase() },
    payment,
  };
}

async function renderDashboard(entries: EntryReview[]) {
  vi.mocked(fetchEditionEntries).mockResolvedValue(entries);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EditionTeamsDashboard editionId="edition-1" />
    </QueryClientProvider>,
  );
  await screen.findByText(entries[0]?.team.name ?? "");
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("payment in the team overview", () => {
  test("shows who marked the payment and filters on it", async () => {
    await renderDashboard([
      createEntry("Alfa", PAID),
      createEntry("Beta", NOT_PAID),
    ]);

    expect(
      screen.getByText("Markert som betalt 30.12.2026, 10:15 av Admin A"),
    ).toBeInTheDocument();

    const filter = screen.getByRole("combobox", {
      name: "Filtrer på betaling",
    });
    fireEvent.change(filter, { target: { value: "unpaid" } });
    expect(screen.queryByText("Alfa")).toBeNull();
    expect(screen.getByText("Beta")).toBeInTheDocument();

    fireEvent.change(filter, { target: { value: "paid" } });
    expect(screen.getByText("Alfa")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).toBeNull();
  });

  test("marks a team as paid", async () => {
    vi.mocked(markEntryPayment).mockResolvedValue(PAID);
    await renderDashboard([createEntry("Beta", NOT_PAID)]);

    vi.mocked(fetchEditionEntries).mockResolvedValue([
      createEntry("Beta", PAID),
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Marker som betalt: Beta" }),
    );

    await waitFor(() =>
      expect(markEntryPayment).toHaveBeenCalledWith("entry-Beta", true),
    );
    expect(
      await screen.findByRole("button", {
        name: "Marker som ikke betalt: Beta",
      }),
    ).toBeInTheDocument();
  });

  test("shows nothing about payment to team managers", async () => {
    await renderDashboard([createEntry("Beta")]);

    expect(screen.queryByText(/betalt/i)).toBeNull();
    expect(
      screen.queryByRole("combobox", { name: "Filtrer på betaling" }),
    ).toBeNull();
  });
});
