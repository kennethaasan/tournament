import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { formatAdminMatchScore, statusLabel } from "./results-helpers";
import type { Match, MatchIndex, ResultsView } from "./results-types";

type MatchSummaryCardProps = {
  match: Match;
  labels: MatchIndex | undefined;
  view: ResultsView;
  onEdit: () => void;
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

export function MatchSummaryCard({
  match,
  labels,
  view,
  onEdit,
}: MatchSummaryCardProps) {
  const kickoffLabel = match.kickoff_at
    ? new Date(match.kickoff_at).toLocaleString("nb-NO")
    : "Tidspunkt ikke satt";
  const summaryScore = formatAdminMatchScore(match);
  const summaryLabel =
    labels?.matchLabel ?? match.code ?? match.group_code ?? "Uten kode";
  const showMeta = view === "comfortable";

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-muted/30">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium text-primary">{summaryLabel}</p>
        <p className="text-base font-semibold text-foreground">
          {labels?.homeLabel ?? match.home_entry_name ?? "Ukjent"} –{" "}
          {labels?.awayLabel ?? match.away_entry_name ?? "Ukjent"}
        </p>
        {showMeta ? (
          <p className="tabular-nums text-sm text-muted-foreground">
            {kickoffLabel}
            {labels?.venueName ? ` · ${labels.venueName}` : ""}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 tabular-nums">
        <Badge variant={statusVariant(match.status)}>
          {statusLabel(match.status)}
        </Badge>
        <span className="min-w-[3rem] text-end font-display text-base font-bold text-foreground">
          {summaryScore}
        </span>
        <Button type="button" size="sm" onClick={onEdit}>
          Rediger
        </Button>
      </div>
    </div>
  );
}
