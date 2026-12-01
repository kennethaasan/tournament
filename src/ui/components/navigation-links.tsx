"use client";

import { ArrowUpRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { type NavLink, navigationLinks } from "@/ui/components/navigation-data";

export type { NavLink };

export function NavigationGrid() {
  const pathname = usePathname();

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {navigationLinks.map((link) => {
        const isActive =
          link.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href as Route}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex flex-col justify-between gap-3 rounded-xl border bg-card p-5 transition-[border-color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive ? "border-primary bg-accent/40" : "border-border",
            )}
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                  {link.label}
                </h3>
                <ArrowUpRight
                  className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {link.description}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
