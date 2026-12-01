"use client";

import { Menu, Trophy, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";

export type CompetitionNavItem = {
  label: string;
  href: Route;
  exact?: boolean;
};

type CompetitionNavLinksProps = {
  items: CompetitionNavItem[];
};

function isItemActive(pathname: string, item: CompetitionNavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function CompetitionDesktopNav({ items }: CompetitionNavLinksProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Turneringsnavigasjon"
      className="hidden items-center gap-1 md:flex"
    >
      {items.map((item) => {
        const active = isItemActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-accent font-semibold text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function CompetitionMobileMenu({
  items,
  competitionName,
}: CompetitionNavLinksProps & { competitionName: string }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  if (items.length <= 1) {
    return null;
  }

  return (
    <div ref={containerRef} className="relative md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? "Lukk turneringsmeny" : "Åpne turneringsmeny"}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-border text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Menu className="h-5 w-5" aria-hidden="true" />
        )}
      </button>

      {open ? (
        <div
          id={menuId}
          className="absolute left-0 top-full z-50 mt-2 w-60 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl"
        >
          <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            {competitionName}
          </p>
          <nav aria-label="Turneringsmeny" className="space-y-1">
            {items.map((item) => {
              const active = isItemActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-accent font-semibold text-accent-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      ) : null}
    </div>
  );
}

type CompetitionBrandBadgeProps = {
  primaryColor?: string | null;
};

export function CompetitionBrandBadge({
  primaryColor,
}: CompetitionBrandBadgeProps) {
  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs"
      style={
        primaryColor
          ? { backgroundColor: primaryColor, color: "#ffffff" }
          : undefined
      }
      aria-hidden="true"
    >
      <Trophy className="h-4 w-4" />
    </span>
  );
}
