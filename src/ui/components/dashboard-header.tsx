"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Calendar, ExternalLink, Menu, Trophy, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";
import { translateEditionStatus } from "@/lib/utils/translations";
import { BrandMark } from "@/ui/components/brand-mark";
import { useDashboardContext } from "@/ui/components/dashboard-sidebar";
import type { NavSection } from "@/ui/components/navigation-data";
import { SignOutButton } from "@/ui/components/sign-out-button";
import { ThemeToggle } from "@/ui/components/theme-toggle";

type DashboardHeaderProps = {
  sections: NavSection[];
};

export function DashboardHeader({ sections }: DashboardHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const {
    context,
    editionId,
    effectiveCompetitionId,
    competitionLinks,
    editionLinks,
  } = useDashboardContext();

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur-md lg:hidden">
      <div className="flex min-h-14 items-center justify-between gap-2 px-4">
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-foreground"
        >
          <BrandMark className="h-5 w-5 text-primary" />
          <span>Turneringsadmin</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
            <DialogPrimitive.Trigger asChild>
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
                <span>Meny</span>
              </button>
            </DialogPrimitive.Trigger>

            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-slate-950/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
              <DialogPrimitive.Content
                aria-label="Dashboard-meny"
                className="fixed inset-y-0 right-0 z-[100] flex w-[min(20rem,88vw)] flex-col border-l border-border bg-popover text-popover-foreground shadow-2xl overscroll-contain data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right duration-200"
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

                <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5">
                  {/* Contextual Competition & Edition links */}
                  {(context?.competition || context?.edition) && (
                    <div className="space-y-3 border-b border-border pb-5">
                      <p className="px-2 text-xs font-semibold text-muted-foreground">
                        Aktiv kontekst
                      </p>

                      {context.competition && (
                        <div className="space-y-1.5">
                          <Link
                            href={`/dashboard/competitions/${context.competition.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-foreground hover:bg-muted"
                          >
                            <Trophy
                              className="h-4 w-4 text-primary"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {context.competition.name}
                            </span>
                          </Link>
                          <nav className="ml-3 space-y-0.5 border-l border-border pl-3">
                            {competitionLinks.map((item) => {
                              const isActive =
                                item.path ===
                                `/dashboard/competitions/${effectiveCompetitionId}`
                                  ? pathname === item.path
                                  : pathname.startsWith(item.path);
                              return (
                                <Link
                                  key={item.path}
                                  href={item.path as Route}
                                  onClick={() => setOpen(false)}
                                  aria-current={isActive ? "page" : undefined}
                                  className={cn(
                                    "block rounded-md px-2.5 py-1.5 text-sm font-medium",
                                    isActive
                                      ? "bg-accent text-accent-foreground"
                                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                  )}
                                >
                                  {item.label}
                                </Link>
                              );
                            })}
                          </nav>
                        </div>
                      )}

                      {context.edition && (
                        <div className="space-y-1.5 pt-1">
                          <Link
                            href={`/dashboard/editions/${context.edition.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-foreground hover:bg-muted"
                          >
                            <Calendar
                              className="h-4 w-4 text-primary"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {context.edition.label}
                            </span>
                            <span className="text-xs font-normal text-muted-foreground">
                              ({translateEditionStatus(context.edition.status)})
                            </span>
                          </Link>
                          <nav className="ml-3 space-y-0.5 border-l border-border pl-3">
                            {editionLinks.map((item) => {
                              const isActive =
                                item.path === `/dashboard/editions/${editionId}`
                                  ? pathname === item.path
                                  : pathname.startsWith(item.path);
                              return (
                                <Link
                                  key={item.path}
                                  href={item.path as Route}
                                  onClick={() => setOpen(false)}
                                  target={
                                    "external" in item && item.external
                                      ? "_blank"
                                      : undefined
                                  }
                                  rel={
                                    "external" in item && item.external
                                      ? "noopener noreferrer"
                                      : undefined
                                  }
                                  aria-current={isActive ? "page" : undefined}
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium",
                                    isActive
                                      ? "bg-accent text-accent-foreground"
                                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                  )}
                                >
                                  <span>{item.label}</span>
                                  {"external" in item && item.external ? (
                                    <ExternalLink
                                      className="h-3.5 w-3.5 opacity-70"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </Link>
                              );
                            })}
                          </nav>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Full role-based navigation (including Dashboard, Varsler, Invitasjoner, Global admin) */}
                  <nav aria-label="Alle dashboard-sider" className="space-y-5">
                    {sections.map((section) => (
                      <div key={section.label} className="space-y-1">
                        <p className="px-2 text-xs font-semibold text-muted-foreground">
                          {section.label}
                        </p>
                        {section.links.map((link) => {
                          const isActive =
                            link.href === "/dashboard"
                              ? pathname === "/dashboard"
                              : pathname.startsWith(link.href);

                          return (
                            <Link
                              key={link.href}
                              href={link.href as Route}
                              onClick={() => setOpen(false)}
                              aria-current={isActive ? "page" : undefined}
                              className={cn(
                                "block rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                                isActive
                                  ? "bg-accent text-accent-foreground font-semibold"
                                  : "text-foreground hover:bg-muted",
                              )}
                            >
                              {link.label}
                            </Link>
                          );
                        })}
                      </div>
                    ))}

                    <div className="border-t border-border pt-3">
                      <Link
                        href="/hjelp"
                        onClick={() => setOpen(false)}
                        className="block rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        Hjelp og brukerveiledning
                      </Link>
                    </div>
                  </nav>
                </div>

                <div className="border-t border-border p-4">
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
