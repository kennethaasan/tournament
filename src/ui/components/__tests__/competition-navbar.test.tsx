import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Route } from "next";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  CompetitionBrandBadge,
  CompetitionDesktopNav,
  CompetitionMobileMenu,
  type CompetitionNavItem,
} from "@/ui/components/competition-navbar";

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

const mockUsePathname = vi.fn(() => "/competitions/vanvikan-julecup");

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

afterEach(() => {
  cleanup();
});

const SAMPLE_ITEMS: CompetitionNavItem[] = [
  {
    label: "Oversikt",
    href: "/competitions/vanvikan-julecup" as Route,
    exact: true,
  },
  {
    label: "Påmelding",
    href: "/competitions/vanvikan-julecup/2026/register" as Route,
  },
  {
    label: "Scoreboard",
    href: "/competitions/vanvikan-julecup/2026/scoreboard" as Route,
  },
  {
    label: "Reglement",
    href: "/competitions/vanvikan-julecup/2026/rules" as Route,
  },
];

describe("CompetitionNavbar components", () => {
  test("marks active competition link on desktop", () => {
    mockUsePathname.mockReturnValue(
      "/competitions/vanvikan-julecup/2026/register",
    );
    render(<CompetitionDesktopNav items={SAMPLE_ITEMS} />);

    expect(screen.getByRole("link", { name: "Påmelding" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Oversikt" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  test("toggles mobile competition menu and closes on Escape", () => {
    mockUsePathname.mockReturnValue("/competitions/vanvikan-julecup");
    render(
      <CompetitionMobileMenu
        items={SAMPLE_ITEMS}
        competitionName="Vanvikan Julecup"
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /åpne turneringsmeny/i,
    });
    fireEvent.click(trigger);

    expect(screen.getByText("Vanvikan Julecup")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Oversikt" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Vanvikan Julecup")).not.toBeInTheDocument();
  });

  test("applies custom primary color to CompetitionBrandBadge", () => {
    const { container } = render(
      <CompetitionBrandBadge primaryColor="#8B1D1D" />,
    );
    const badge = container.querySelector("span");
    expect(badge).toHaveStyle({ backgroundColor: "#8B1D1D" });
  });
});
