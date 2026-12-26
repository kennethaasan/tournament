"use client";

import { Check, Minus, Play, Plus } from "lucide-react";
import type { components } from "@/lib/api/generated/openapi";
import { cn } from "@/lib/utils/cn";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { formatAdminMatchScore, statusLabel } from "./results-helpers";
import type { Match, MatchIndex, ResultsView } from "./results-types";

type MatchSummaryCardProps = {
  match: Match;
  labels: MatchIndex | undefined;
  view: ResultsView;
  isUpdating?: boolean;
  onEdit: () => void;
  onQuickUpdate?: (
    payload: components["schemas"]["UpdateMatchRequest"],
  ) => Promise<boolean>;
};

function statusVariant(status: Match["status"]) {
  switch (status) {
    case "in_progress":
      return "destructive" as const;
    case "finalized":
      return "success" as const;
    case "disputed":
      return "warning" as const;
    default:
      return "outline" as const;
  }
}

const TIME_FORMATTER = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export function MatchSummaryCard({
  match,
  labels,
  view,
  isUpdating = false,
  onEdit,
  onQuickUpdate,
}: MatchSummaryCardProps) {
  const kickoffDate = match.kickoff_at ? new Date(match.kickoff_at) : null;
  const hasValidKickoff =
    kickoffDate !== null && Number.isFinite(kickoffDate.getTime());
  const kickoffLabel = hasValidKickoff
    ? view === "compact"
      ? TIME_FORMATTER.format(kickoffDate)
      : DATE_TIME_FORMATTER.format(kickoffDate)
    : "Tidspunkt ikke satt";

  const homeLabel = labels?.homeLabel ?? match.home_entry_name ?? "Ukjent";
  const awayLabel = labels?.awayLabel ?? match.away_entry_name ?? "Ukjent";
  const homeReg = match.home_score?.regulation ?? 0;
  const awayReg = match.away_score?.regulation ?? 0;
  const summaryScore = formatAdminMatchScore(match);
  const summaryLabel =
    labels?.matchLabel ?? match.code ?? match.group_code ?? "Uten kode";
  const isLive = match.status === "in_progress";
  const isScheduled = match.status === "scheduled";

  function triggerQuickScore(nextHome: number, nextAway: number) {
    if (!onQuickUpdate) return;
    void onQuickUpdate({
      score: {
        home: { regulation: Math.max(0, nextHome) },
        away: { regulation: Math.max(0, nextAway) },
      },
      expected: {
        status: match.status,
        home_score: { regulation: homeReg },
        away_score: { regulation: awayReg },
      },
    });
  }

  function triggerQuickStatus(nextStatus: "in_progress" | "finalized") {
    if (!onQuickUpdate) return;
    // No score here: this list may be older than the stored result.
    void onQuickUpdate({
      status: nextStatus,
      expected: { status: match.status },
    });
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between",
        isLive
          ? "border-red-500/40 bg-red-500/[0.03] hover:bg-red-500/[0.06]"
          : "border-border hover:bg-muted/30",
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-primary">{summaryLabel}</span>
          <span className="text-muted-foreground tabular-nums">
            {kickoffLabel}
          </span>
          {labels?.venueName ? (
            <span className="text-muted-foreground">· {labels.venueName}</span>
          ) : null}
        </div>
        <p className="truncate text-base font-semibold text-foreground">
          {homeLabel}{" "}
          <span className="font-normal text-muted-foreground">–</span>{" "}
          {awayLabel}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-2.5 tabular-nums">
        <Badge variant={statusVariant(match.status)}>
          {isLive ? (
            <span
              className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current"
              aria-hidden="true"
            />
          ) : null}
          {statusLabel(match.status)}
        </Badge>

        {isLive && onQuickUpdate ? (
          <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1">
            <button
              type="button"
              disabled={isUpdating || homeReg <= 0}
              onClick={() => triggerQuickScore(homeReg - 1, awayReg)}
              aria-label={`Reduser mål for ${homeLabel}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => triggerQuickScore(homeReg + 1, awayReg)}
              aria-label={`Øk mål for ${homeLabel}`}
              className="inline-flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-md bg-emerald-600/10 px-1.5 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-600/20 disabled:opacity-50 dark:text-emerald-300"
            >
              <span>{homeReg}</span>
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
            <span className="px-0.5 text-xs font-semibold text-muted-foreground">
              –
            </span>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => triggerQuickScore(homeReg, awayReg + 1)}
              aria-label={`Øk mål for ${awayLabel}`}
              className="inline-flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-md bg-emerald-600/10 px-1.5 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-600/20 disabled:opacity-50 dark:text-emerald-300"
            >
              <span>{awayReg}</span>
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={isUpdating || awayReg <= 0}
              onClick={() => triggerQuickScore(homeReg, awayReg - 1)}
              aria-label={`Reduser mål for ${awayLabel}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <span className="min-w-[3.25rem] text-center font-display text-base font-bold text-foreground">
            {summaryScore}
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {isScheduled && onQuickUpdate ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isUpdating}
              onClick={() => triggerQuickStatus("in_progress")}
              aria-label={`Start ${homeLabel} mot ${awayLabel}`}
            >
              <Play className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Start
            </Button>
          ) : null}

          {isLive && onQuickUpdate ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isUpdating}
              onClick={() => triggerQuickStatus("finalized")}
              aria-label={`Fullfør ${homeLabel} mot ${awayLabel}`}
            >
              <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Fullfør
            </Button>
          ) : null}

          <Button type="button" size="sm" onClick={onEdit}>
            Rediger
          </Button>
        </div>
      </div>
    </div>
  );
}
