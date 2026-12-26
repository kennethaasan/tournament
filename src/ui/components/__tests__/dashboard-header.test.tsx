import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DashboardHeader } from "@/ui/components/dashboard-header";
import { buildDashboardSections } from "@/ui/components/navigation-data";

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(() => ({
    data: undefined,
    isLoading: false,
    error: null,
  })),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const mockUsePathname = vi.fn(() => "/dashboard/admin/overview");

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  usePathname: () => mockUsePathname(),
}));

vi.mock("@/ui/components/theme-toggle", () => ({
  ThemeToggle: () => <button type="button">Theme Toggle</button>,
}));

vi.mock("@/ui/components/sign-out-button", () => ({
  SignOutButton: () => <button type="button">Logg ut</button>,
}));

afterEach(() => {
  cleanup();
  mockUsePathname.mockReturnValue("/dashboard/admin/overview");
});

describe("DashboardHeader", () => {
  const sections = buildDashboardSections({
    isGlobalAdmin: true,
    isCompetitionAdmin: true,
    isTeamManager: true,
  });

  test("renders header element", () => {
    render(<DashboardHeader sections={sections} />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });

  test("renders dashboard link with brand name", () => {
    render(<DashboardHeader sections={sections} />);
    const homeLink = screen.getByRole("link", { name: /turneringsadmin/i });
    expect(homeLink).toHaveAttribute("href", "/dashboard");
  });

  test("renders desktop sign out and mobile menu button with theme toggle", () => {
    render(<DashboardHeader sections={sections} />);
    expect(screen.getByRole("button", { name: /meny/i })).toBeInTheDocument();
    expect(screen.getByText("Theme Toggle")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logg ut" })).toBeInTheDocument();
  });

  test("renders Dashboard › Kamptropp breadcrumb for team manager squad page", () => {
    const teamManagerSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: false,
      isTeamManager: true,
    });
    mockUsePathname.mockReturnValue(
      "/dashboard/editions/ed-1/teams/team-1/squad",
    );

    render(
      <DashboardHeader
        sections={teamManagerSections}
        canManageEditions={false}
      />,
    );

    expect(screen.getByText("Kamptropp")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  test("opens mobile drawer with full navigation, user info, and sign out", () => {
    render(
      <DashboardHeader
        sections={sections}
        user={{
          name: "Global Admin",
          email: "admin@example.com",
          roleLabel: "Global admin",
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /meny/i }));

    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Invitasjoner" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ny konkurranse" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Global Admin")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logg ut" })).toBeInTheDocument();
  });

  test("marks current page as active inside drawer", () => {
    const compAdminSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: true,
      isTeamManager: false,
    });

    mockUsePathname.mockReturnValue("/dashboard/competitions");

    render(<DashboardHeader sections={compAdminSections} />);
    fireEvent.click(screen.getByRole("button", { name: /meny/i }));

    const competitionsLink = screen.getByRole("link", {
      name: /mine konkurranser/i,
    });
    expect(competitionsLink).toHaveAttribute("aria-current", "page");
  });
});
