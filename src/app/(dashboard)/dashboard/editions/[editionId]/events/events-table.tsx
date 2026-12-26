"use client";

import { Search, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";

export type EditionEventListItem = {
  id: string;
  matchId: string;
  eventType:
    | "goal"
    | "own_goal"
    | "penalty_goal"
    | "assist"
    | "yellow_card"
    | "red_card";
  eventLabel: string;
  createdAtLabel: string;
  matchLabel: string;
  matchMeta: string;
  teamName: string;
  playerName: string;
  minuteLabel: string;
};

type EditionEventsTableProps = {
  editionId: string;
  events: EditionEventListItem[];
};

const TYPE_FILTERS: Array<{
  value: EditionEventListItem["eventType"] | "all";
  label: string;
}> = [
  { value: "all", label: "Alle" },
  { value: "goal", label: "Mål" },
  { value: "penalty_goal", label: "Straffemål" },
  { value: "own_goal", label: "Selvmål" },
  { value: "assist", label: "Assist" },
  { value: "yellow_card", label: "Gult kort" },
  { value: "red_card", label: "Rødt kort" },
];

function badgeVariant(type: EditionEventListItem["eventType"]) {
  switch (type) {
    case "goal":
    case "penalty_goal":
      return "success" as const;
    case "yellow_card":
      return "warning" as const;
    case "red_card":
    case "own_goal":
      return "destructive" as const;
    default:
      return "outline" as const;
  }
}

export function EditionEventsTable({
  editionId,
  events,
}: EditionEventsTableProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    EditionEventListItem["eventType"] | "all"
  >("all");

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return events.filter((event) => {
      if (typeFilter !== "all" && event.eventType !== typeFilter) {
        return false;
      }
      if (!trimmed) {
        return true;
      }
      return (
        event.playerName.toLowerCase().includes(trimmed) ||
        event.teamName.toLowerCase().includes(trimmed) ||
        event.matchLabel.toLowerCase().includes(trimmed)
      );
    });
  }, [events, query, typeFilter]);

  return (
    <Card className="border-border bg-card">
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="font-display text-lg text-foreground">
              Kamp-hendelser
            </CardTitle>
            <CardDescription className="tabular-nums">
              Viser {filtered.length} av {events.length} registrerte hendelser i
              denne utgaven.
            </CardDescription>
          </div>
          {events.length > 0 ? (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Søk spiller, lag, kamp..."
                aria-label="Søk i hendelser"
                className="min-h-9 w-full rounded-lg border border-input bg-card pl-9 pr-8 py-1.5 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Tøm søk"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {events.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {TYPE_FILTERS.map((filter) => {
              const isActive = typeFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setTypeFilter(filter.value)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="p-0">
        {events.length === 0 ? (
          <p className="mx-6 mb-6 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Ingen hendelser registrert ennå.
          </p>
        ) : filtered.length === 0 ? (
          <p className="mx-6 mb-6 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Ingen hendelser matcher søket eller filteret.
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-border">
            <table className="min-w-full divide-y divide-border text-left text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tidspunkt</th>
                  <th className="px-4 py-3 font-semibold">Kamp</th>
                  <th className="px-4 py-3 font-semibold">Lag</th>
                  <th className="px-4 py-3 font-semibold">Hendelse</th>
                  <th className="px-4 py-3 font-semibold">Spiller</th>
                  <th className="px-4 py-3 font-semibold">Min</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Handling
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((event) => (
                  <tr
                    key={event.id}
                    className="bg-card transition-colors hover:bg-muted/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      {event.createdAtLabel}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {event.matchLabel}
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {event.matchMeta}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {event.teamName}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={badgeVariant(event.eventType)}>
                        {event.eventLabel}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {event.playerName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground tabular-nums">
                      {event.minuteLabel}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={
                            `/dashboard/editions/${editionId}/results?match=${event.matchId}` as Route
                          }
                        >
                          Åpne kamp
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
