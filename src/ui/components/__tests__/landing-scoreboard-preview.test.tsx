import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { BrandMark } from "@/ui/components/brand-mark";
import { LandingScoreboardPreview } from "@/ui/components/landing-scoreboard-preview";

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

afterEach(() => {
  cleanup();
});

describe("LandingScoreboardPreview", () => {
  test("switches between matches, standings, and screen preview tabs", () => {
    render(<LandingScoreboardPreview />);

    expect(screen.getByText(/Trondheim Nord/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Tabell" }));
    expect(screen.getByRole("table")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Storskjerm" }));
    expect(screen.getByText("Toppscorere")).toBeInTheDocument();
  });

  test("switches between standard and Christmas competition themes", () => {
    render(<LandingScoreboardPreview />);

    expect(screen.getByText("Trondheim Cup 2025")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Juletema" }));
    expect(screen.getByText("Vanvikan Julecup 2025")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Standard" }));
    expect(screen.getByText("Trondheim Cup 2025")).toBeInTheDocument();
  });
});

describe("BrandMark", () => {
  test("renders decorative SVG emblem", () => {
    const { container } = render(<BrandMark />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });
});
