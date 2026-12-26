"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronRight, Menu, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BrandMark } from "@/ui/components/brand-mark";
import {
  DashboardNavContent,
  type SidebarTeamLink,
  SidebarUserCard,
  type SidebarUserInfo,
  useDashboardContext,
} from "@/ui/components/dashboard-sidebar";
import type { NavSection } from "@/ui/components/navigation-data";
import { SignOutButton } from "@/ui/components/sign-out-button";
import { ThemeToggle } from "@/ui/components/theme-toggle";

type DashboardHeaderProps = {
  sections: NavSection[];
  user?: SidebarUserInfo;
  teams?: SidebarTeamLink[];
  canManageEditions?: boolean;
};

type BreadcrumbFallback = {
  parent?: { label: string; href: Route };
  current: string;
};

function resolveFallbackBreadcrumb(pathname: string): BreadcrumbFallback {
  if (pathname === "/dashboard") return { current: "Dashboard" };
  if (pathname.startsWith("/dashboard/admin/overview")) {
    return { current: "Alle konkurranser" };
  }
  if (pathname.startsWith("/dashboard/admin/audit")) {
    return { current: "Revisjonslogg" };
  }
  if (pathname.startsWith("/dashboard/notifications")) {
    return { current: "Varsler" };
  }
  if (pathname.startsWith("/dashboard/invitations")) {
    return { current: "Invitasjoner" };
  }
  if (pathname.startsWith("/dashboard/competitions/new")) {
    return { current: "Ny konkurranse" };
  }
  if (pathname.startsWith("/dashboard/competitions")) {
    return { current: "Mine konkurranser" };
  }
  if (pathname.endsWith("/squad")) {
    return {
      parent: { label: "Dashboard", href: "/dashboard" },
      current: "Kamptropp",
    };
  }
  if (pathname.startsWith("/dashboard/teams")) {
    return {
      parent: { label: "Dashboard", href: "/dashboard" },
      current: "Lag og stall",
    };
  }
  return { current: "Dashboard" };
}

function resolveContextSubpage(pathname: string): string | null {
  if (pathname.endsWith("/venues")) return "Arenaer";
  if (pathname.endsWith("/editions/new")) return "Ny utgave";
  if (pathname.endsWith("/schedule")) return "Kampoppsett";
  if (pathname.endsWith("/teams")) return "Lag og tropp";
  if (pathname.endsWith("/squad")) return "Kamptropp";
  if (pathname.endsWith("/results")) return "Kamp-administrasjon";
  if (pathname.endsWith("/events")) return "Hendelser";
  if (pathname.endsWith("/scoreboard")) return "Storskjerm";
  return null;
}

export function DashboardHeader({
  sections,
  user,
  teams = [],
  canManageEditions = true,
}: DashboardHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { context } = useDashboardContext(canManageEditions);
  const subpageLabel = resolveContextSubpage(pathname);
  const fallback = resolveFallbackBreadcrumb(pathname);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
        {/* Mobile brand */}
        <Link
          href="/dashboard"
          className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-foreground lg:hidden"
        >
          <BrandMark className="h-5 w-5 text-primary" />
          <span>Turneringsadmin</span>
        </Link>

        {/* Desktop contextual breadcrumb */}
        <nav
          aria-label="Brødsmulesti"
          className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex"
        >
          {context?.competition ? (
            <>
              <Link
                href={
                  `/dashboard/competitions/${context.competition.id}` as Route
                }
                className={
                  context.edition || subpageLabel
                    ? "truncate font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    : "truncate font-semibold text-foreground"
                }
              >
                {context.competition.name}
              </Link>
              {context.edition ? (
                <>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <Link
                    href={`/dashboard/editions/${context.edition.id}` as Route}
                    className={
                      subpageLabel
                        ? "truncate font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                        : "truncate font-semibold text-foreground"
                    }
                  >
                    {context.edition.label}
                  </Link>
                </>
              ) : null}
              {subpageLabel ? (
                <>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-foreground">
                    {subpageLabel}
                  </span>
                </>
              ) : null}
            </>
          ) : (
            <>
              {fallback.parent ? (
                <>
                  <Link
                    href={fallback.parent.href}
                    className="truncate font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                  >
                    {fallback.parent.label}
                  </Link>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                </>
              ) : null}
              <span className="truncate font-semibold text-foreground">
                {fallback.current}
              </span>
            </>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />

          <div className="hidden lg:block">
            <SignOutButton />
          </div>

          <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
            <DialogPrimitive.Trigger asChild>
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
                <span>Meny</span>
              </button>
            </DialogPrimitive.Trigger>

            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
              <DialogPrimitive.Content
                aria-label="Dashboard-meny"
                className="fixed inset-y-0 right-0 z-[100] flex w-[min(20rem,88vw)] flex-col border-l border-border bg-popover text-popover-foreground shadow-2xl overscroll-contain duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
              >
                <div className="flex min-h-14 items-center justify-between border-b border-border px-4">
                  <DialogPrimitive.Title className="font-display text-base font-bold text-foreground">
                    Navigasjon
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Close className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <X className="h-5 w-5" aria-hidden="true" />
                    <span className="sr-only">Lukk meny</span>
                  </DialogPrimitive.Close>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-5">
                  <DashboardNavContent
                    sections={sections}
                    teams={teams}
                    canManageEditions={canManageEditions}
                    onNavigate={() => setOpen(false)}
                  />
                </div>

                <div className="space-y-3 border-t border-border bg-muted/30 p-4">
                  {user ? <SidebarUserCard user={user} /> : null}
                  <SignOutButton className="w-full" />
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </div>
      </div>
    </header>
  );
}
