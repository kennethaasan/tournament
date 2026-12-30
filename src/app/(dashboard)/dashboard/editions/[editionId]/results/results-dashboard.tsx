"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type EntryReview,
  editionEntriesQueryKey,
  fetchEditionEntries,
} from "@/lib/api/entries-client";
import type { components } from "@/lib/api/generated/openapi";
import {
  deleteMatch,
  editionMatchesQueryKey,
  fetchEditionMatches,
  matchDetailQueryKey,
  updateMatch,
} from "@/lib/api/matches-client";
import {
  editionVenuesQueryKey,
  fetchEditionVenues,
  type Venue,
} from "@/lib/api/venues-client";
import { isProblemError } from "@/lib/errors/problem";
import { MATCH_EVENTS_CONFLICT_TYPE } from "@/lib/matches/problems";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/dialog";
import { EditionHeader } from "../edition-dashboard";
import {
  KnockoutSuggestionsPanel,
  type KnockoutUpdate,
} from "./knockout-suggestions-panel";
import { MatchEditorCard } from "./match-editor-card";
import { MatchSummaryCard } from "./match-summary-card";
import {
  buildMatchIndex,
  doesMatchIndexPassFilters,
  groupMatches,
} from "./results-helpers";
import type { Match, MatchStatus, ResultsFilters } from "./results-types";

const EMPTY_ENTRIES: EntryReview[] = [];
const EMPTY_MATCHES: Match[] = [];
const EMPTY_VENUES: Venue[] = [];

const MATCHES_REFETCH_INTERVAL_MS = 5_000;
const CONFLICT_TOAST_DURATION_MS = 10_000;

const STATUS_TABS: Array<{ value: MatchStatus | "all"; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "in_progress", label: "Pågår" },
  { value: "scheduled", label: "Planlagt" },
  { value: "finalized", label: "Fullført" },
  { value: "disputed", label: "Tvist" },
];

export function ResultsDashboard({ editionId }: { editionId: string }) {
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<ResultsFilters>({
    query: "",
    status: "all",
    roundLabel: "all",
    groupCode: "all",
    venueId: "all",
    teamId: "all",
    view: "comfortable",
  });
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [updatingMatchId, setUpdatingMatchId] = useState<string | null>(null);
  const [conflictCount, setConflictCount] = useState(0);
  const [eventsConflictCount, setEventsConflictCount] = useState(0);
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(
    () => new Set(),
  );

  // Support deep-linking directly into a specific match (?match=<id>)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const matchParam = new URLSearchParams(window.location.search).get("match");
    if (matchParam) {
      setEditingMatchId(matchParam);
    }
  }, []);

  // Keyboard shortcut: press "/" outside inputs to jump straight to match search
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || editingMatchId) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingMatchId]);

  const matchesQuery = useQuery({
    queryKey: editionMatchesQueryKey(editionId),
    queryFn: ({ signal }) => fetchEditionMatches(editionId, { signal }),
    // Results are registered on several devices at once. The interval pauses
    // while the page is hidden, so also refetch when it becomes visible.
    refetchInterval: MATCHES_REFETCH_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });

  const entriesQuery = useQuery({
    queryKey: editionEntriesQueryKey(editionId),
    queryFn: ({ signal }) => fetchEditionEntries(editionId, { signal }),
  });

  const venuesQuery = useQuery({
    queryKey: editionVenuesQueryKey(editionId),
    queryFn: ({ signal }) => fetchEditionVenues(editionId, { signal }),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      matchId,
      payload,
    }: {
      matchId: string;
      payload: components["schemas"]["UpdateMatchRequest"];
    }) => updateMatch(matchId, payload),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(matchDetailQueryKey(variables.matchId), data);
      queryClient.setQueryData<Match[]>(
        editionMatchesQueryKey(editionId),
        (current) => {
          if (!current) {
            return current;
          }
          return current.map((match) =>
            match.id === data.id ? { ...match, ...data } : match,
          );
        },
      );
      void queryClient.invalidateQueries({
        queryKey: editionMatchesQueryKey(editionId),
      });
      void queryClient.invalidateQueries({
        queryKey: matchDetailQueryKey(variables.matchId),
      });
      toast.success("Kampen er oppdatert.");
    },
    onError: async (error, variables) => {
      if (isProblemError(error) && error.problem.status === 409) {
        toast.error(error.problem.title, {
          description: error.problem.detail,
          duration: CONFLICT_TOAST_DURATION_MS,
        });
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: editionMatchesQueryKey(editionId),
          }),
          queryClient.invalidateQueries({
            queryKey: matchDetailQueryKey(variables.matchId),
          }),
        ]);
        setEventsConflictCount((count) => count + 1);
        // An unsaved result is still valid when only the events have changed.
        if (error.problem.type !== MATCH_EVENTS_CONFLICT_TYPE) {
          setConflictCount((count) => count + 1);
        }
        return;
      }
      toast.error(
        error instanceof Error ? error.message : "Kunne ikke oppdatere kampen.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (matchId: string) => deleteMatch(matchId),
    onSuccess: (_data, matchId) => {
      void queryClient.invalidateQueries({
        queryKey: editionMatchesQueryKey(editionId),
      });
      void queryClient.invalidateQueries({
        queryKey: matchDetailQueryKey(matchId),
      });
      toast.success("Kampen er slettet.");
      setEditingMatchId(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Kunne ikke slette kampen.",
      );
    },
  });

  const matches = matchesQuery.data ?? EMPTY_MATCHES;
  const entries = entriesQuery.data ?? EMPTY_ENTRIES;
  const sortedEntries = useMemo(
    () =>
      [...entries].sort((left, right) =>
        left.team.name.localeCompare(right.team.name, "nb", {
          sensitivity: "base",
        }),
      ),
    [entries],
  );
  const entryMap = useMemo(
    () => new Map(entries.map((entry) => [entry.entry.id, entry])),
    [entries],
  );
  const venues = venuesQuery.data ?? EMPTY_VENUES;
  const venueMap = useMemo(
    () => new Map(venues.map((venue) => [venue.id, venue])),
    [venues],
  );
  const isLoading =
    matchesQuery.isLoading || venuesQuery.isLoading || entriesQuery.isLoading;
  // A failed refetch must not hide the matches that are already loaded.
  const loadError =
    matchesQuery.error instanceof Error && !matchesQuery.data
      ? matchesQuery.error.message
      : entriesQuery.error instanceof Error
        ? entriesQuery.error.message
        : venuesQuery.error instanceof Error
          ? venuesQuery.error.message
          : null;

  const sortedMatches = useMemo(
    () =>
      [...matches].sort((left, right) => {
        const leftTime = left.kickoff_at
          ? new Date(left.kickoff_at).getTime()
          : 0;
        const rightTime = right.kickoff_at
          ? new Date(right.kickoff_at).getTime()
          : 0;
        if (leftTime !== rightTime) {
          return leftTime - rightTime;
        }
        return left.id.localeCompare(right.id);
      }),
    [matches],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<MatchStatus | "all", number> = {
      all: sortedMatches.length,
      scheduled: 0,
      in_progress: 0,
      finalized: 0,
      disputed: 0,
    };
    for (const match of sortedMatches) {
      if (match.status in counts) {
        counts[match.status as MatchStatus] += 1;
      }
    }
    return counts;
  }, [sortedMatches]);

  const matchIndexes = useMemo(
    () => matches.map((match) => buildMatchIndex(match, entryMap, venueMap)),
    [entryMap, matches, venueMap],
  );

  const matchIndexById = useMemo(
    () => new Map(matchIndexes.map((match) => [match.id, match])),
    [matchIndexes],
  );

  const roundOptions = useMemo(
    () =>
      Array.from(
        new Set(
          matchIndexes
            .map((match) => match.roundLabel)
            .filter((label): label is string => Boolean(label)),
        ),
      ).sort((left, right) => left.localeCompare(right, "nb")),
    [matchIndexes],
  );

  const groupOptions = useMemo(
    () =>
      Array.from(
        new Set(
          matchIndexes
            .map((match) => match.groupCode)
            .filter((code): code is string => Boolean(code)),
        ),
      ).sort((left, right) => left.localeCompare(right, "nb")),
    [matchIndexes],
  );

  const teamOptions = useMemo(() => {
    const uniqueTeams = new Map<string, { id: string; name: string }>();
    for (const entry of entries) {
      if (!uniqueTeams.has(entry.team.id)) {
        uniqueTeams.set(entry.team.id, {
          id: entry.team.id,
          name: entry.team.name,
        });
      }
    }
    return Array.from(uniqueTeams.values()).sort((left, right) =>
      left.name.localeCompare(right.name, "nb"),
    );
  }, [entries]);

  const filteredMatches = useMemo(() => {
    return sortedMatches.filter((match) => {
      const index = matchIndexById.get(match.id);
      if (!index) {
        return false;
      }
      return doesMatchIndexPassFilters(index, filters);
    });
  }, [filters, matchIndexById, sortedMatches]);

  const groupedMatches = useMemo(
    () => groupMatches(filteredMatches),
    [filteredMatches],
  );

  const navigationList =
    filteredMatches.length > 0 ? filteredMatches : sortedMatches;
  const activeMatchIndex = editingMatchId
    ? navigationList.findIndex((match) => match.id === editingMatchId)
    : -1;
  const activeMatch = editingMatchId
    ? (matches.find((match) => match.id === editingMatchId) ?? null)
    : null;
  const previousMatch =
    activeMatchIndex > 0
      ? (navigationList[activeMatchIndex - 1] ?? null)
      : null;
  const nextMatch =
    activeMatchIndex >= 0 && activeMatchIndex < navigationList.length - 1
      ? (navigationList[activeMatchIndex + 1] ?? null)
      : null;

  const activeMatchLabel = activeMatch
    ? (matchIndexById.get(activeMatch.id)?.matchLabel ??
      activeMatch.code ??
      activeMatch.group_code ??
      "Kamp")
    : "Kamp";

  const hasActiveFilters =
    filters.query.trim().length > 0 ||
    filters.status !== "all" ||
    filters.roundLabel !== "all" ||
    filters.groupCode !== "all" ||
    filters.venueId !== "all" ||
    filters.teamId !== "all";

  async function handleSaveMatch(
    matchId: string,
    payload: components["schemas"]["UpdateMatchRequest"],
  ) {
    setUpdatingMatchId(matchId);
    try {
      await updateMutation.mutateAsync({
        matchId,
        payload,
      });
      return true;
    } catch {
      return false;
    } finally {
      setUpdatingMatchId(null);
    }
  }

  async function handleApplyKnockoutTeams(updates: KnockoutUpdate[]) {
    const failedMatches: string[] = [];
    let teamCount = 0;

    for (const { matchId, payload } of updates) {
      try {
        await updateMatch(matchId, payload);
        teamCount += Object.keys(payload).length;
      } catch {
        failedMatches.push(
          matchIndexById.get(matchId)?.matchLabel ?? "Ukjent kamp",
        );
      }
    }

    await queryClient.invalidateQueries({
      queryKey: editionMatchesQueryKey(editionId),
    });
    for (const { matchId } of updates) {
      void queryClient.invalidateQueries({
        queryKey: matchDetailQueryKey(matchId),
      });
    }

    if (failedMatches.length > 0) {
      toast.error(
        `Kunne ikke sette inn lag i ${failedMatches.join(", ")}. Prøv igjen.`,
      );
      return false;
    }

    toast.success(`${teamCount} lag er satt inn i sluttspillet.`);
    return true;
  }

  const renderMatchBlock = (match: Match) => {
    const labels = matchIndexById.get(match.id);
    return (
      <MatchSummaryCard
        key={match.id}
        match={match}
        labels={labels}
        view={filters.view}
        isUpdating={updatingMatchId === match.id && updateMutation.isPending}
        onEdit={() => setEditingMatchId(match.id)}
        onQuickUpdate={(payload) => handleSaveMatch(match.id, payload)}
      />
    );
  };

  return (
    <div className="space-y-6">
      <EditionHeader
        editionId={editionId}
        pageTitle="Kamp-administrasjon"
        pageDescription="Start kamper, registrer mål direkte i listen, eller åpne en kamp for målscorere og kort. Endringer oppdaterer scoreboardet umiddelbart."
      />

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card px-4 py-4 text-sm text-muted-foreground">
          Laster kamper …
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : sortedMatches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Ingen kamper registrert ennå.
        </div>
      ) : (
        <>
          {matchesQuery.error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <span>
                Kunne ikke oppdatere kampene. Listen kan være utdatert.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void matchesQuery.refetch()}
              >
                Prøv igjen
              </Button>
            </div>
          ) : null}

          <KnockoutSuggestionsPanel
            matches={sortedMatches}
            onRefresh={async () => !(await matchesQuery.refetch()).isError}
            onApply={handleApplyKnockoutTeams}
          />

          <section className="space-y-4 rounded-xl border border-border bg-card p-4">
            {/* 1-click Matchday Status Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filtrer kamper etter status"
                className="flex flex-wrap items-center gap-1.5"
              >
                {STATUS_TABS.map((tab) => {
                  const count = statusCounts[tab.value];
                  if (tab.value === "disputed" && count === 0) {
                    return null;
                  }
                  const isActive = filters.status === tab.value;
                  const isLiveTab = tab.value === "in_progress" && count > 0;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() =>
                        setFilters((current) => ({
                          ...current,
                          status: tab.value,
                        }))
                      }
                      className={cn(
                        "inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 tabular-nums",
                        isActive
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted",
                      )}
                    >
                      {isLiveTab ? (
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            isActive ? "bg-white" : "bg-red-500",
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>{tab.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[11px] leading-none",
                          isActive
                            ? "bg-white/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        view: "compact",
                      }))
                    }
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                      filters.view === "compact"
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Kompakt
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        view: "comfortable",
                      }))
                    }
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                      filters.view === "comfortable"
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Komfort
                  </button>
                </div>
                {hasActiveFilters ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        query: "",
                        status: "all",
                        roundLabel: "all",
                        groupCode: "all",
                        venueId: "all",
                        teamId: "all",
                      }))
                    }
                  >
                    Nullstill
                  </Button>
                ) : null}
              </div>
            </div>

            {/* 1-click Venue / Pitch pills when multiple arenas exist */}
            {venues.length >= 2 && venues.length <= 8 ? (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                <span className="mr-1 text-xs font-medium text-muted-foreground">
                  Bane:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFilters((current) => ({ ...current, venueId: "all" }))
                  }
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    filters.venueId === "all"
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  Alle baner
                </button>
                {venues.map((venue) => (
                  <button
                    key={venue.id}
                    type="button"
                    onClick={() =>
                      setFilters((current) => ({
                        ...current,
                        venueId: venue.id,
                      }))
                    }
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      filters.venueId === venue.id
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {venue.name}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Search + detailed filters */}
            <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 md:grid-cols-4 lg:grid-cols-6">
              <div className="col-span-2 space-y-1.5 lg:col-span-2">
                <label
                  htmlFor="match-search"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Søk (trykk / for hurtigsøk)
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    id="match-search"
                    value={filters.query}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        query: event.target.value,
                      }))
                    }
                    placeholder="Lag, kode, runde..."
                    className="min-h-10 w-full rounded-lg border border-input bg-card pl-9 pr-8 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                  {filters.query ? (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((current) => ({ ...current, query: "" }))
                      }
                      aria-label="Tøm søk"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="match-round"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Runde
                </label>
                <select
                  id="match-round"
                  value={filters.roundLabel}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      roundLabel: event.target.value,
                    }))
                  }
                  className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:px-3"
                >
                  <option value="all">Alle</option>
                  {roundOptions.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="match-group"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Gruppe
                </label>
                <select
                  id="match-group"
                  value={filters.groupCode}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      groupCode: event.target.value,
                    }))
                  }
                  className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:px-3"
                >
                  <option value="all">Alle</option>
                  {groupOptions.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="match-venue"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Arena
                </label>
                <select
                  id="match-venue"
                  value={filters.venueId}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      venueId: event.target.value,
                    }))
                  }
                  className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:px-3"
                >
                  <option value="all">Alle</option>
                  {venues.map((venue) => (
                    <option key={venue.id} value={venue.id}>
                      {venue.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="match-team"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Lag
                </label>
                <select
                  id="match-team"
                  value={filters.teamId}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      teamId: event.target.value,
                    }))
                  }
                  className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:px-3"
                >
                  <option value="all">Alle</option>
                  {teamOptions.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>
                Viser {filteredMatches.length} av {sortedMatches.length} kamper
              </span>
              {groupedMatches.length > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCollapsedGroupKeys(new Set())}
                    className="font-medium text-primary hover:underline"
                  >
                    Åpne alle
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroupKeys(
                        new Set(groupedMatches.map((group) => group.key)),
                      )
                    }
                    className="font-medium text-primary hover:underline"
                  >
                    Skjul alle
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          {filteredMatches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
              Ingen kamper matcher filteret.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedMatches.map((group) => {
                const isCollapsed = collapsedGroupKeys.has(group.key);
                return (
                  <section
                    key={group.key}
                    className="rounded-2xl border border-border bg-card p-4"
                  >
                    <header className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-foreground">
                          {group.title}
                        </h3>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {group.subtitle ? `${group.subtitle} · ` : ""}
                          {group.matches.length}{" "}
                          {group.matches.length === 1 ? "kamp" : "kamper"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setCollapsedGroupKeys((current) => {
                            const next = new Set(current);
                            if (next.has(group.key)) {
                              next.delete(group.key);
                            } else {
                              next.add(group.key);
                            }
                            return next;
                          })
                        }
                      >
                        {isCollapsed ? "Vis" : "Skjul"}
                      </Button>
                    </header>

                    {isCollapsed ? null : (
                      <div className="mt-3 space-y-2.5">
                        {group.matches.map((match) => renderMatchBlock(match))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(editingMatchId)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingMatchId(null);
          }
        }}
      >
        <DialogContent size="3xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div>
                <DialogTitle>Rediger {activeMatchLabel}</DialogTitle>
                {activeMatchIndex >= 0 ? (
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    Kamp {activeMatchIndex + 1} av {navigationList.length}
                  </p>
                ) : null}
              </div>

              {navigationList.length > 1 ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!previousMatch || updateMutation.isPending}
                    onClick={() =>
                      previousMatch && setEditingMatchId(previousMatch.id)
                    }
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                    Forrige
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!nextMatch || updateMutation.isPending}
                    onClick={() => nextMatch && setEditingMatchId(nextMatch.id)}
                  >
                    Neste
                    <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </div>
          </DialogHeader>
          {activeMatch ? (
            <MatchEditorCard
              match={activeMatch}
              entries={sortedEntries}
              entryMap={entryMap}
              venues={venues}
              isSaving={updateMutation.isPending}
              isDeleting={deleteMutation.isPending}
              hasNextMatch={Boolean(nextMatch)}
              conflictCount={conflictCount}
              eventsConflictCount={eventsConflictCount}
              onSave={(payload) => handleSaveMatch(activeMatch.id, payload)}
              onSaveAndNext={
                nextMatch
                  ? async (payload) => {
                      const ok = await handleSaveMatch(activeMatch.id, payload);
                      if (ok) {
                        setEditingMatchId(nextMatch.id);
                      }
                      return ok;
                    }
                  : undefined
              }
              onDelete={async () => {
                try {
                  await deleteMutation.mutateAsync(activeMatch.id);
                  return true;
                } catch {
                  return false;
                }
              }}
              onClose={() => setEditingMatchId(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
