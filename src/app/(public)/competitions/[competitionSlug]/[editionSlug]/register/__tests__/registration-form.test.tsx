import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type PublicRegistrationInfo,
  setAccountPassword,
  submitPublicRegistration,
} from "@/lib/api/registration-client";
import { ProblemError } from "@/lib/errors/problem";
import { PublicRegistrationForm } from "../registration-form";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}));

vi.mock("@/lib/auth-client", () => ({
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/api/registration-client", () => ({
  submitPublicRegistration: vi.fn(),
  setAccountPassword: vi.fn(),
}));

const mockSubmit = vi.mocked(submitPublicRegistration);
const mockSetPassword = vi.mocked(setAccountPassword);

const baseInfo: PublicRegistrationInfo = {
  competition: {
    id: "019b5c27-f8d3-7717-9b3a-da6accf12415",
    name: "Vanvikan Julecup",
    slug: "vanvikan-julecup",
    description: "Tradisjonsrik julecup.",
  },
  edition: {
    id: "01a22e32-eb3e-72b9-9dea-1f5572735a43",
    label: "Vanvikan Julecup 2026",
    slug: "2026",
    format: "hybrid",
    timezone: "Europe/Oslo",
    status: "published",
    registration_window: {
      opens_at: "2026-11-30T20:00:00.000Z",
      closes_at: "2026-12-22T22:59:00.000Z",
    },
    contact_email: "post@vanvikan.no",
    contact_phone: null,
    entries_locked_at: null,
    starts_at: "2026-12-30T09:00:00.000Z",
    has_rules: true,
    registration_status: "open",
  },
  entries: [
    {
      id: "01a22e32-eb3e-72b9-9dea-1f5572735a99",
      team_name: "7 Slag",
      status: "approved",
      submitted_at: "2026-11-30T20:15:00.000Z",
      manager_name: "Per Lagleder",
      squad_count: 6,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("PublicRegistrationForm", () => {
  test("submits a new team registration and shows squad management + optional password setup", async () => {
    mockSubmit.mockResolvedValueOnce({
      team: {
        id: "team-1",
        name: "Vanvikan Oldboys",
        slug: "vanvikan-julecup-2026-vanvikan-oldboys",
        contact_email: "ola@example.no",
        contact_phone: null,
      },
      entry: {
        id: "entry-1",
        edition_id: baseInfo.edition.id,
        team_id: "team-1",
        status: "pending",
        submitted_at: "2026-11-30T21:00:00.000Z",
      },
      squad: {
        id: "squad-1",
        entry_id: "entry-1",
        locked_at: null,
      },
      account: {
        email: "ola@example.no",
        created: true,
        authenticated: true,
        has_custom_password: false,
      },
      dashboard_urls: {
        squad: `/dashboard/editions/${baseInfo.edition.id}/teams/team-1/squad`,
        roster: "/dashboard/teams/team-1/roster",
        dashboard: "/dashboard",
      },
    });
    mockSetPassword.mockResolvedValueOnce({ status: true });

    render(<PublicRegistrationForm info={baseInfo} initialUser={null} />);

    expect(screen.getByText("Lagleder: Per Lagleder")).toBeInTheDocument();
    expect(screen.getByText("6 spillere")).toBeInTheDocument();
    expect(
      screen.getByText(/Lagnavn og navn på lagleder vises på den offentlige/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Lagnavn"), {
      target: { value: "Vanvikan Oldboys" },
    });
    fireEvent.change(screen.getByLabelText("Kontaktperson / lagleder"), {
      target: { value: "Ola Nordmann" },
    });
    fireEvent.change(screen.getByLabelText("E-post"), {
      target: { value: "ola@example.no" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Meld på lag" }));

    await waitFor(() => {
      expect(
        screen.getByText("Vanvikan Oldboys er påmeldt Vanvikan Julecup 2026!"),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole("link", { name: "Administrer spillertropp" }),
    ).toHaveAttribute(
      "href",
      `/dashboard/editions/${baseInfo.edition.id}/teams/team-1/squad`,
    );

    // Optional password form is visible for auto-created accounts
    fireEvent.change(screen.getByLabelText("Nytt passord"), {
      target: { value: "TrygtPassord123!" },
    });
    fireEvent.change(screen.getByLabelText("Bekreft passord"), {
      target: { value: "TrygtPassord123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lagre passord" }));

    await waitFor(() => {
      expect(mockSetPassword).toHaveBeenCalledWith("TrygtPassord123!");
      expect(screen.getByRole("status")).toHaveTextContent(
        "Passordet er lagret!",
      );
    });
  });

  test("prompts for password when email already belongs to an existing account", async () => {
    mockSubmit
      .mockRejectedValueOnce(
        new ProblemError({
          type: "https://tournament.app/problems/registration/password-required",
          title: "Passord kreves",
          status: 409,
          detail:
            "Det finnes allerede en konto med denne e-postadressen. Skriv inn passordet ditt for å bekrefte påmeldingen.",
          meta: { requires_password: true },
        }),
      )
      .mockResolvedValueOnce({
        team: {
          id: "team-2",
          name: "Leksvik IL",
          slug: "vanvikan-julecup-2026-leksvik-il",
          contact_email: "kari@example.no",
          contact_phone: null,
        },
        entry: {
          id: "entry-2",
          edition_id: baseInfo.edition.id,
          team_id: "team-2",
          status: "pending",
          submitted_at: "2026-11-30T21:05:00.000Z",
        },
        squad: {
          id: "squad-2",
          entry_id: "entry-2",
          locked_at: null,
        },
        account: {
          email: "kari@example.no",
          created: false,
          authenticated: true,
          has_custom_password: true,
        },
        dashboard_urls: {
          squad: `/dashboard/editions/${baseInfo.edition.id}/teams/team-2/squad`,
          roster: "/dashboard/teams/team-2/roster",
          dashboard: "/dashboard",
        },
      });

    render(<PublicRegistrationForm info={baseInfo} initialUser={null} />);

    expect(screen.getByText("Lagleder: Per Lagleder")).toBeInTheDocument();
    expect(screen.getByText("6 spillere")).toBeInTheDocument();
    expect(
      screen.getByText(/Lagnavn og navn på lagleder vises på den offentlige/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Lagnavn"), {
      target: { value: "Leksvik IL" },
    });
    fireEvent.change(screen.getByLabelText("Kontaktperson / lagleder"), {
      target: { value: "Kari Hansen" },
    });
    fireEvent.change(screen.getByLabelText("E-post"), {
      target: { value: "kari@example.no" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Meld på lag" }));

    const passwordInput = await screen.findByLabelText(
      "Passord for eksisterende konto",
    );
    fireEvent.change(passwordInput, {
      target: { value: "SecretPassword123!" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Bekreft passord og meld på lag" }),
    );

    await waitFor(() => {
      expect(mockSubmit).toHaveBeenLastCalledWith(
        "vanvikan-julecup",
        "2026",
        expect.objectContaining({
          team_name: "Leksvik IL",
          contact_email: "kari@example.no",
          password: "SecretPassword123!",
        }),
      );
      expect(
        screen.getByText("Leksvik IL er påmeldt Vanvikan Julecup 2026!"),
      ).toBeInTheDocument();
    });
  });

  test("renders closed state without registration form when registration is closed", () => {
    render(
      <PublicRegistrationForm
        info={{
          ...baseInfo,
          edition: {
            ...baseInfo.edition,
            registration_status: "closed",
          },
        }}
        initialUser={null}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Påmeldingen er stengt" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Lagnavn")).not.toBeInTheDocument();
    expect(screen.getByText("Påmeldte lag")).toBeInTheDocument();
    expect(screen.getByText("7 Slag")).toBeInTheDocument();
  });

  test("displays contact email and public registered teams list while registration is open", () => {
    render(<PublicRegistrationForm info={baseInfo} initialUser={null} />);

    expect(
      screen.getByRole("link", { name: "post@vanvikan.no" }),
    ).toHaveAttribute("href", "mailto:post@vanvikan.no");
    expect(screen.getByText("Påmeldte lag")).toBeInTheDocument();
    expect(screen.getByText("7 Slag")).toBeInTheDocument();
    expect(screen.getByText("Godkjent")).toBeInTheDocument();
  });
});
