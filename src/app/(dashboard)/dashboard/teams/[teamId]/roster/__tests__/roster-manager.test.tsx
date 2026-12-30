import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { updateTeam } from "@/lib/api/teams-client";
import { RosterManager } from "../roster-manager";

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
  useQueryClient: vi.fn(),
}));

vi.mock("@/lib/api/teams-client", () => ({
  addTeamMember: vi.fn(),
  fetchTeamRoster: vi.fn(),
  removeTeamMember: vi.fn(),
  teamRosterQueryKey: vi.fn((teamId: string) => ["team", teamId, "roster"]),
  updateTeam: vi.fn(),
  updateTeamMember: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("RosterManager rename deadline policy", () => {
  const queryClient = {
    invalidateQueries: vi.fn(),
  };

  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useQueryClient).mockReturnValue(
      queryClient as unknown as ReturnType<typeof useQueryClient>,
    );
    vi.mocked(useMutation).mockImplementation(
      (options) =>
        ({
          mutateAsync: async (variables: unknown) => {
            const result = await options.mutationFn?.(
              variables as never,
              {} as never,
            );
            options.onSuccess?.(
              result as never,
              variables as never,
              undefined as never,
              {} as never,
            );
            return result;
          },
          isPending: false,
        }) as unknown as ReturnType<typeof useMutation>,
    );
  });

  test("allows renaming team and shows registration deadline when can_rename is true", async () => {
    vi.mocked(useQuery).mockReturnValue({
      data: {
        team: {
          id: "team-1",
          name: "Vanvikan Oldboys",
          slug: "vanvikan-oldboys",
        },
        members: [],
        edit_policy: {
          is_admin: false,
          is_locked_for_manager: false,
          can_add: true,
          can_modify: true,
          can_rename: true,
          reason: null,
          rename_reason: null,
          rename_deadline_at: "2026-12-20T22:59:00.000Z",
        },
      },
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useQuery>);

    vi.mocked(updateTeam).mockResolvedValue({
      id: "team-1",
      name: "Vanvikan IL",
      slug: "vanvikan-il",
    });

    render(<RosterManager teamId="team-1" />);

    expect(
      screen.getByText(/Lagnavn kan endres frem til påmeldingsfristen:/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Endre navn/i }));
    fireEvent.change(screen.getByLabelText("Lagnavn"), {
      target: { value: "Vanvikan IL" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Lagre$/i }));

    await waitFor(() => {
      expect(updateTeam).toHaveBeenCalledWith("team-1", {
        name: "Vanvikan IL",
      });
    });
  });

  test("hides rename button and shows locked notice after registration deadline while keeping player edits enabled", () => {
    vi.mocked(useQuery).mockReturnValue({
      data: {
        team: {
          id: "team-1",
          name: "Vanvikan Oldboys",
          slug: "vanvikan-oldboys",
        },
        members: [
          {
            membership_id: "mem-1",
            person: {
              id: "p-1",
              full_name: "Per Hansen",
              first_name: "Per",
              last_name: "Hansen",
            },
            role: "player",
            status: "active",
          },
        ],
        edit_policy: {
          is_admin: false,
          is_locked_for_manager: false,
          can_add: true,
          can_modify: true,
          can_rename: false,
          reason: null,
          rename_reason:
            "Påmeldingsfristen har utløpt. Lagnavnet kan kun endres av turneringsadministrator.",
          rename_deadline_at: "2026-12-01T10:00:00.000Z",
        },
      },
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useQuery>);

    render(<RosterManager teamId="team-1" />);

    expect(screen.queryByRole("button", { name: /Endre navn/i })).toBeNull();
    expect(screen.getByText("Lagnavn låst")).toBeInTheDocument();
    expect(
      screen.getByText(/Påmeldingsfristen har utløpt/i),
    ).toBeInTheDocument();
    // Existing player controls remain enabled because tournament has not started
    expect(
      screen.getByRole("button", { name: /Rediger/i }),
    ).toBeInTheDocument();
  });

  test("lists players alphabetically regardless of jersey number", () => {
    const member = (id: string, name: string, jerseyNumber: number | null) => ({
      membership_id: id,
      person: { id, full_name: name },
      role: "player",
      status: "active",
      jersey_number: jerseyNumber,
    });
    vi.mocked(useQuery).mockReturnValue({
      data: {
        team: { id: "team-1", name: "Testlaget", slug: "testlaget" },
        members: [
          member("m-1", "Øyvind Test", 1),
          member("m-2", "Carl Test", null),
          member("m-3", "Anders Test", 99),
        ],
      },
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useQuery>);

    render(<RosterManager teamId="team-1" />);

    expect(
      screen.getAllByText(/ Test$/).map((element) => element.textContent),
    ).toEqual(["Anders Test", "Carl Test", "Øyvind Test"]);
  });
});
