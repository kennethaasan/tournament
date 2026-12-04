import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { navigationLinks } from "@/ui/components/navigation-data";
import { NavigationGrid } from "@/ui/components/navigation-links";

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

describe("navigationLinks", () => {
  test("exports navigation links array", () => {
    expect(navigationLinks).toBeInstanceOf(Array);
    expect(navigationLinks.length).toBeGreaterThan(0);
  });

  test("each link has required properties", () => {
    for (const link of navigationLinks) {
      expect(link).toHaveProperty("label");
      expect(link).toHaveProperty("href");
      expect(link).toHaveProperty("description");
    }
  });
});

describe("NavigationGrid", () => {
  test("renders all navigation links as direct accessible cards", () => {
    render(<NavigationGrid />);

    for (const link of navigationLinks) {
      const anchor = screen.getByRole("link", {
        name: new RegExp(link.label, "i"),
      });
      expect(anchor).toHaveAttribute("href", link.href);
      expect(screen.getByText(link.description)).toBeInTheDocument();
    }
  });

  test("marks active link with aria-current page", () => {
    render(<NavigationGrid />);

    const activeLink = screen.getByRole("link", { name: /Alle konkurranser/i });
    expect(activeLink).toHaveAttribute("aria-current", "page");
    expect(activeLink).toHaveClass("border-primary");
  });

  test("does not render decorative Snarvei or Aktiv chips", () => {
    render(<NavigationGrid />);

    expect(screen.queryByText("Snarvei")).not.toBeInTheDocument();
    expect(screen.queryByText("Aktiv")).not.toBeInTheDocument();
  });
});
