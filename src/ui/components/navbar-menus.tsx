"use client";

import { ChevronDown, Menu, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils/cn";

type NavItem = {
  label: string;
  href: Route;
};

type SiteHeaderShellProps = {
  variant?: "default" | "hero";
  children: React.ReactNode;
};

/**
 * Sticky single-line header shell.
 * On hero-led pages it starts borderless and transparent over the hero surface (y = 0)
 * and transitions smoothly to a solid surface once scrolled.
 */
export function SiteHeaderShell({
  variant = "default",
  children,
}: SiteHeaderShellProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (variant !== "hero") {
      return;
    }

    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [variant]);

  const isHeroAtRest = variant === "hero" && !scrolled;

  return (
    <header
      data-hero-rest={isHeroAtRest ? "true" : "false"}
      className={cn(
        "sticky top-0 z-[60] transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        isHeroAtRest
          ? "border-b border-white/10 bg-[#0b1936]/90 text-white backdrop-blur-md"
          : "border-b border-border bg-card/95 text-foreground backdrop-blur-md",
      )}
    >
      {children}
    </header>
  );
}

type DesktopNavLinksProps = {
  items: NavItem[];
  isHero?: boolean;
};

export function DesktopNavLinks({
  items,
  isHero = false,
}: DesktopNavLinksProps) {
  const pathname = usePathname();

  return (
    <>
      {items.map((item) => {
        const isActive =
          item.href === "/dashboard" || item.href === "/"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isHero
                ? isActive
                  ? "bg-white/15 font-semibold text-white"
                  : "text-white/85 hover:bg-white/10 hover:text-white"
                : isActive
                  ? "bg-accent font-semibold text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

type AdminDropdownProps = {
  items: NavItem[];
  isHero?: boolean;
};

export function AdminDropdown({ items, isHero = false }: AdminDropdownProps) {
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

  const isAnyActive = items.some((item) => pathname.startsWith(item.href));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isHero
            ? isAnyActive || open
              ? "bg-white/15 font-semibold text-white"
              : "text-white/85 hover:bg-white/10 hover:text-white"
            : isAnyActive || open
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <span>Global admin</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 transition-transform duration-150",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          id={menuId}
          className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          {items.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "block rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

type PublicMobileMenuProps = {
  items: NavItem[];
  adminItems?: NavItem[];
  isHero?: boolean;
};

export function PublicMobileMenu({
  items,
  adminItems = [],
  isHero = false,
}: PublicMobileMenuProps) {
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

  return (
    <div ref={containerRef} className="relative md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? "Lukk meny" : "Åpne meny"}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isHero
            ? "border-white/25 text-white hover:bg-white/10"
            : "border-border text-foreground hover:bg-muted",
        )}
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
          <nav aria-label="Hovedmeny" className="space-y-1">
            {items.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "block rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            {adminItems.length > 0 ? (
              <>
                <div className="my-2 border-t border-border" />
                <p className="px-3 py-1 text-xs font-semibold text-muted-foreground">
                  Global admin
                </p>
                {adminItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted"
                  >
                    {item.label}
                  </Link>
                ))}
              </>
            ) : null}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
