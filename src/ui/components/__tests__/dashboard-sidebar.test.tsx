import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DashboardSidebar } from "@/ui/components/dashboard-sidebar";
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

afterEach(() => {
  cleanup();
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

  test("renders Oversikt section with role links", () => {
    const compAdminSections = buildDashboardSections({
      isGlobalAdmin: false,
      isCompetitionAdmin: true,
      isTeamManager: false,
    });
    render(<DashboardSidebar sections={compAdminSections} />);
    expect(screen.getByText("Oversikt")).toBeInTheDocument();
    expect(screen.getByText("Mine konkurranser")).toBeInTheDocument();
  });

  test("renders Global administrasjon section for global admin without fake telemetry", () => {
    render(<DashboardSidebar sections={sections} />);
    expect(screen.getByText("Global administrasjon")).toBeInTheDocument();
    expect(screen.getByText("Revisjon")).toBeInTheDocument();
    expect(screen.queryByText("System Status")).not.toBeInTheDocument();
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
