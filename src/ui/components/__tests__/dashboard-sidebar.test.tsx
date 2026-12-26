import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DashboardSidebar } from "@/ui/components/dashboard-sidebar";
import { buildDashboardSections } from "@/ui/components/navigation-data";

const mockUseQuery = vi.fn((_options?: unknown) => ({
  data: undefined,
  isLoading: false,
  error: null,
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => mockUseQuery(options),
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
const mockUseParams = vi.fn(() => ({}));

vi.mock("next/navigation", () => ({
  useParams: () => mockUseParams(),
  usePathname: () => mockUsePathname(),
}));

afterEach(() => {
  cleanup();
  mockUseQuery.mockClear();
  mockUseParams.mockReturnValue({});
  mockUsePathname.mockReturnValue("/dashboard/admin/overview");
});

describe("DashboardSidebar", () => {
  const sections = buildDashboardSections({
    isGlobalAdmin: true,
    isCompetitionAdmin: true,
    isTeamManager: true,
  });

  test("renders as complementary landmark when sections have links", () => {
    const compAdminSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: true,
      isTeamManager: false,
    });
    render(<DashboardSidebar sections={compAdminSections} />);
    expect(screen.getByRole("complementary")).toBeInTheDocument();
  });

  test("always renders fixed complementary sidebar with brand link for global admin", () => {
    render(<DashboardSidebar sections={sections} />);
    expect(screen.getByRole("complementary")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /turneringsadmin/i }),
    ).toHaveAttribute("href", "/dashboard");
  });

  test("renders Konkurranser section with Mine konkurranser and Ny konkurranse for competition admin", () => {
    const compAdminSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: true,
      isTeamManager: false,
    });
    render(<DashboardSidebar sections={compAdminSections} />);
    expect(screen.getByText("Konkurranser")).toBeInTheDocument();
    expect(screen.getByText("Mine konkurranser")).toBeInTheDocument();
    expect(screen.getByText("Ny konkurranse")).toBeInTheDocument();
  });

  test("renders Global administrasjon section with Alle konkurranser and Revisjonslogg for global admin", () => {
    render(<DashboardSidebar sections={sections} />);
    expect(screen.getByText("Global administrasjon")).toBeInTheDocument();
    expect(screen.getByText("Alle konkurranser")).toBeInTheDocument();
    expect(screen.getByText("Revisjonslogg")).toBeInTheDocument();
    expect(screen.queryByText("System Status")).not.toBeInTheDocument();
  });

  test("renders Mine lag section for team manager and disables edition admin context query", () => {
    const teamManagerSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: false,
      isTeamManager: true,
    });
    mockUseParams.mockReturnValue({ editionId: "ed-1", teamId: "team-1" });
    mockUsePathname.mockReturnValue(
      "/dashboard/editions/ed-1/teams/team-1/squad",
    );

    render(
      <DashboardSidebar
        sections={teamManagerSections}
        teams={[{ id: "team-1", name: "Trondheim Nord" }]}
        canManageEditions={false}
      />,
    );

    expect(screen.getByText("Mine lag")).toBeInTheDocument();
    const teamLink = screen.getByRole("link", { name: "Trondheim Nord" });
    expect(teamLink).toHaveAttribute("href", "/dashboard/teams/team-1/roster");
    expect(teamLink).toHaveAttribute("aria-current", "page");
    expect(mockUseQuery).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false }),
    );
  });

  test("marks current page as active when link exists", () => {
    const compAdminSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: true,
      isTeamManager: false,
    });

    mockUsePathname.mockReturnValue("/dashboard/competitions");

    render(<DashboardSidebar sections={compAdminSections} />);
    const competitionsLink = screen.getByRole("link", {
      name: /mine konkurranser/i,
    });
    expect(competitionsLink).toHaveAttribute("aria-current", "page");
    expect(competitionsLink).toHaveClass("bg-accent");
  });
});
