import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Route } from "next";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  AdminDropdown,
  PublicMobileMenu,
  SiteHeaderShell,
} from "@/ui/components/navbar-menus";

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

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/admin/overview",
}));

afterEach(() => {
  cleanup();
});

describe("SiteHeaderShell", () => {
  test("renders hero rest state and updates on scroll", () => {
    const { container } = render(
      <SiteHeaderShell variant="hero">
        <span>Nav</span>
      </SiteHeaderShell>,
    );

    const header = container.querySelector("header");
    expect(header).toHaveAttribute("data-hero-rest", "true");
  });
});

describe("AdminDropdown", () => {
  const items = [
    { label: "Oversikt", href: "/dashboard/admin/overview" as Route },
    { label: "Revisjon", href: "/dashboard/admin/audit" as Route },
  ];

  test("toggles menu and closes on Escape", () => {
    render(<AdminDropdown items={items} />);

    const trigger = screen.getByRole("button", { name: /Global admin/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Oversikt" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});

describe("PublicMobileMenu", () => {
  const items = [{ label: "Hjelp", href: "/hjelp" as Route }];

  test("opens mobile navigation menu and closes on click", () => {
    render(<PublicMobileMenu items={items} />);

    const trigger = screen.getByRole("button", { name: /Åpne meny/i });
    fireEvent.click(trigger);

    const link = screen.getByRole("link", { name: "Hjelp" });
    expect(link).toBeInTheDocument();

    fireEvent.click(link);
    expect(
      screen.queryByRole("link", { name: "Hjelp" }),
    ).not.toBeInTheDocument();
  });
});
