import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/ui/components/button";

export type PageHeroProps = {
  /** Optional contextual parent label (e.g. breadcrumb context). Rendered as subtle plain text, never as a decorative pill. */
  eyebrow?: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: Route;
  secondaryAction?: ReactNode;
};

/**
 * Compact, workspace-first page header for dashboards, admin tools, and documentation.
 * Opens directly into live content with zero marketing banner bloat.
 */
export function PageHero({
  eyebrow,
  title,
  description,
  actionHref,
  actionLabel,
  secondaryAction,
}: PageHeroProps) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-[65ch] text-base text-muted-foreground">
          {description}
        </p>
      </div>

      {actionHref && actionLabel ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button asChild size="default">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
          {secondaryAction}
        </div>
      ) : secondaryAction ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {secondaryAction}
        </div>
      ) : null}
    </header>
  );
}
