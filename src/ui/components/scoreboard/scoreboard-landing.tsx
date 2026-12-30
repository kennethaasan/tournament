"use client";

import { ChevronDown } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import {
  CountdownBadge,
  EmptyState,
  MatchRowSkeleton,
  SearchInput,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableHeadRow,
  TableRow,
} from "./scoreboard-shared";
import type {
  LandingLayoutProps,
  MatchSortOption,
  MatchStatusFilter,
  ScoreboardMatch,
  ScoreboardStanding,
  ScoreboardTopScorer,
} from "./scoreboard-ui-types";
import {
  compareMatchesDefault,
  computeMatchStats,
  formatKickoff,
  formatKickoffTime,
  formatMatchLabel,
  formatMatchScore,
  formatVenueLabel,
  isLiveMatch,
} from "./scoreboard-utils";

type CollapsibleSectionProps = {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
};

function CollapsibleSection({
  title,
  count,
  defaultOpen = true,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-xl border border-white/20 bg-white/5 shadow-xl backdrop-blur">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between border-b border-white/10 px-5 py-3 text-left transition hover:bg-white/5"
        aria-expanded={isOpen}
      >
        <h2 className="text-lg font-semibold text-white">
          {title}
          {count !== undefined ? (
            <span className="ml-2 text-sm font-normal text-white/60">
              ({count})
            </span>
          ) : null}
        </h2>
        <svg
          className={`h-5 w-5 text-white/60 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>
      {isOpen ? <div>{children}</div> : null}
    </section>
  );
}

type FilterBarProps = {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  statusFilter: MatchStatusFilter;
  onStatusFilterChange: (filter: MatchStatusFilter) => void;
  sortOption: MatchSortOption;
  onSortOptionChange: (option: MatchSortOption) => void;
};

function normalizeGroupLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^gruppe\s+/u, "");
}

function isPlaceholderGroupName(value: string): boolean {
  return value.trim().toLowerCase() === "ingen visningsnavn";
}

function formatGroupTitle(
  groupCode?: string | null,
  groupName?: string | null,
) {
  const code = groupCode?.trim() ?? "";
  const rawName = groupName?.trim() ?? "";
  const name = isPlaceholderGroupName(rawName) ? "" : rawName;

  if (!name) {
    return `Gruppe ${code}`;
  }

  if (normalizeGroupLabel(code) === normalizeGroupLabel(name)) {
    return `Gruppe ${code || name}`;
  }

  return `Gruppe ${code} · ${name}`;
}

function FilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  sortOption,
  onSortOptionChange,
}: FilterBarProps) {
  const statusOptions: Array<{ value: MatchStatusFilter; label: string }> = [
    { value: "all", label: "Alle" },
    { value: "live", label: "Live" },
    { value: "scheduled", label: "Planlagt" },
    { value: "finalized", label: "Ferdig" },
  ];

  const sortOptions: Array<{ value: MatchSortOption; label: string }> = [
    { value: "time", label: "Tid" },
    { value: "venue", label: "Bane" },
    { value: "group", label: "Gruppe" },
  ];

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="w-full sm:max-w-xs">
        <SearchInput
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Søk lag..."
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {/* Status Filter */}
        <div className="inline-flex h-9 items-center gap-0.5 rounded-xl border border-white/20 bg-black/25 p-1">
          {statusOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onStatusFilterChange(option.value)}
              className={`inline-flex h-7 items-center rounded-lg px-2.5 text-xs font-semibold transition-colors duration-150 ${
                statusFilter === option.value
                  ? "bg-white text-slate-950 shadow-sm"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Sort Dropdown */}
        <div className="relative inline-flex items-center">
          <select
            value={sortOption}
            onChange={(e) =>
              onSortOptionChange(e.target.value as MatchSortOption)
            }
            className="h-9 appearance-none rounded-xl border border-white/20 bg-black/25 pl-3 pr-8 text-xs font-semibold text-white outline-none transition-colors duration-150 hover:bg-black/35 focus-visible:ring-2 focus-visible:ring-white/50"
            aria-label="Sorter etter"
          >
            {sortOptions.map((option) => (
              <option
                key={option.value}
                value={option.value}
                className="bg-slate-900 text-white"
              >
                Sorter: {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-white/75"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}

export function LandingLayout({
  data,
  entryNames,
  overlayText,
  hasHighlight,
  showTopScorers = true,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  sortOption,
  onSortOptionChange,
  connectionStatus: _connectionStatus,
  lastUpdated: _lastUpdated,
  isLoading,
}: LandingLayoutProps) {
  // Filter and sort matches
  const filteredMatches = useMemo(() => {
    let matches = [...data.matches];

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      matches = matches.filter((match) => {
        const homeName = (
          entryNames.get(match.home.entryId ?? "") ?? match.home.name
        ).toLowerCase();
        const awayName = (
          entryNames.get(match.away.entryId ?? "") ?? match.away.name
        ).toLowerCase();
        return homeName.includes(query) || awayName.includes(query);
      });
    }

    // Apply status filter
    if (statusFilter !== "all") {
      matches = matches.filter((match) => {
        if (statusFilter === "live") {
          return isLiveMatch(match.status);
        }
        return match.status === statusFilter;
      });
    }

    // Apply sorting
    matches.sort((a, b) => {
      switch (sortOption) {
        case "venue":
          return (a.venueName ?? "").localeCompare(b.venueName ?? "");
        case "group":
          return (a.groupCode ?? "").localeCompare(b.groupCode ?? "");
        default:
          // Default: time -> venue -> group
          return compareMatchesDefault(a, b);
      }
    });

    return matches;
  }, [data.matches, entryNames, searchQuery, statusFilter, sortOption]);

  const liveMatches = useMemo(
    () => data.matches.filter((m) => isLiveMatch(m.status)),
    [data.matches],
  );

  const upcomingMatches = useMemo(
    () =>
      data.matches
        .filter((m) => m.status === "scheduled")
        .sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime())
        .slice(0, 4),
    [data.matches],
  );

  const stats = useMemo(() => computeMatchStats(data.matches), [data.matches]);

  const registeredEntries = useMemo(
    () => data.entries.filter((entry) => entry.status !== "withdrawn"),
    [data.entries],
  );

  return (
    <div className="space-y-6">
      {/* Tournament Stats Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Kamper" value={stats.totalMatches} />
        <StatCard label="Mål" value={stats.totalGoals} />
        <StatCard label="Spilt" value={stats.completedMatches} />
        <StatCard
          label="Live"
          value={stats.liveMatches}
          highlight={stats.liveMatches > 0}
        />
      </div>

      {/* Highlight Banner */}
      {hasHighlight && overlayText ? (
        <div className="rounded-xl border border-white/30 bg-white/15 px-5 py-4 text-sm text-white backdrop-blur">
          <p className="text-sm font-medium text-white/80">Høydepunkt</p>
          <p className="mt-0.5 text-lg font-semibold">{overlayText}</p>
        </div>
      ) : null}

      {/* Registered Teams (prominent before matches are scheduled) */}
      {data.matches.length === 0 ? (
        <CollapsibleSection
          title="Påmeldte lag"
          count={registeredEntries.length}
          defaultOpen
        >
          <RegisteredTeamsContent entries={registeredEntries} />
        </CollapsibleSection>
      ) : null}

      {/* Live and Upcoming Matches */}
      <div
        className={`grid gap-6 ${liveMatches.length > 0 ? "lg:grid-cols-2" : ""}`}
      >
        {liveMatches.length > 0 ? (
          <MatchSection
            title="Live nå"
            matches={liveMatches}
            entryNames={entryNames}
            emptyText="Ingen kamper pågår akkurat nå."
            showCountdown={false}
          />
        ) : null}
        <MatchSection
          title="Neste kamper"
          matches={upcomingMatches}
          entryNames={entryNames}
          emptyText="Ingen kommende kamper registrert."
          showCountdown
        />
      </div>

      {/* Full Schedule with Filters */}
      <CollapsibleSection title="Kampoversikt" count={filteredMatches.length}>
        <div className="space-y-4">
          <div className="px-5 pt-5">
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={onSearchChange}
              statusFilter={statusFilter}
              onStatusFilterChange={onStatusFilterChange}
              sortOption={sortOption}
              onSortOptionChange={onSortOptionChange}
            />
          </div>
          {isLoading ? (
            <div className="space-y-0 px-5 pb-5">
              <MatchRowSkeleton />
              <MatchRowSkeleton />
              <MatchRowSkeleton />
            </div>
          ) : (
            <ScheduleTable matches={filteredMatches} entryNames={entryNames} />
          )}
        </div>
      </CollapsibleSection>

      {/* Standings */}
      {data.tables.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.tables.map((table) => (
            <CollapsibleSection
              key={table.groupId}
              title={formatGroupTitle(table.groupCode, table.groupName)}
              count={table.standings.length}
            >
              <StandingsTableContent
                standings={table.standings}
                entryNames={entryNames}
              />
            </CollapsibleSection>
          ))}
        </div>
      ) : (
        <CollapsibleSection title="Tabell" count={data.standings.length}>
          <StandingsTableContent
            standings={data.standings}
            entryNames={entryNames}
          />
        </CollapsibleSection>
      )}

      {/* Top Scorers */}
      {showTopScorers ? (
        <CollapsibleSection title="Toppscorere" count={data.topScorers.length}>
          <TopScorersContent
            scorers={data.topScorers}
            entryNames={entryNames}
          />
        </CollapsibleSection>
      ) : null}

      {/* Registered Teams (collapsed once schedule is published) */}
      {data.matches.length > 0 && registeredEntries.length > 0 ? (
        <CollapsibleSection
          title="Påmeldte lag"
          count={registeredEntries.length}
          defaultOpen={false}
        >
          <RegisteredTeamsContent entries={registeredEntries} />
        </CollapsibleSection>
      ) : null}
    </div>
  );
}

function RegisteredTeamsContent({
  entries,
}: {
  entries: LandingLayoutProps["data"]["entries"];
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  if (entries.length === 0) {
    return (
      <div className="p-5 text-sm text-white/70">
        Ingen påmeldte lag registrert ennå.
      </div>
    );
  }

  function toggleExpanded(entryId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) {
        next.delete(entryId);
      } else {
        next.add(entryId);
      }
      return next;
    });
  }

  return (
    <ul className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map((entry, index) => {
        const players = entry.players ?? [];
        const hasPlayers = players.length > 0;
        const isExpanded = expandedIds.has(entry.id);
        const squadCount = entry.squadCount ?? players.length;

        const headerContent = (
          <>
            <div className="min-w-0 flex-1 space-y-0.5 text-left">
              <p className="truncate font-medium">
                <span className="mr-2 text-xs text-white/65 tabular-nums">
                  {index + 1}.
                </span>
                {entry.name}
              </p>
              {entry.managerName ? (
                <p className="truncate text-xs text-white/65">
                  Lagleder: {entry.managerName}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {squadCount > 0 ? (
                <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-medium text-white/85 tabular-nums">
                  {squadCount} {squadCount === 1 ? "spiller" : "spillere"}
                </span>
              ) : null}
              {entry.status ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    entry.status === "approved"
                      ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
                      : "border-white/25 bg-white/10 text-white/80"
                  }`}
                >
                  {entry.status === "approved" ? "Godkjent" : "Påmeldt"}
                </span>
              ) : null}
              {hasPlayers ? (
                <ChevronDown
                  className={`h-4 w-4 text-white/65 transition-transform ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              ) : null}
            </div>
          </>
        );

        return (
          <li
            key={entry.id}
            className="overflow-hidden rounded-lg border border-white/15 bg-white/5 text-sm text-white"
          >
            {hasPlayers ? (
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggleExpanded(entry.id)}
                className="flex w-full items-start justify-between gap-2 px-3.5 py-2.5 transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                {headerContent}
              </button>
            ) : (
              <div className="flex items-start justify-between gap-2 px-3.5 py-2.5">
                {headerContent}
              </div>
            )}
            {hasPlayers && isExpanded ? (
              <ul className="divide-y divide-white/10 border-t border-white/10 bg-black/15 px-3.5 py-2 text-xs text-white/85">
                {players.map((player) => (
                  <li
                    key={`${entry.id}-${player.jerseyNumber ?? "x"}-${player.name}`}
                    className="flex items-center justify-between gap-2 py-1"
                  >
                    <span className="truncate">
                      {player.jerseyNumber !== null ? (
                        <span className="mr-2 font-semibold text-white/65 tabular-nums">
                          #{player.jerseyNumber}
                        </span>
                      ) : null}
                      {player.name}
                    </span>
                    {player.position ? (
                      <span className="shrink-0 text-white/60">
                        {player.position}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

type StatCardProps = {
  label: string;
  value: number;
  highlight?: boolean;
};

function StatCard({ label, value, highlight = false }: StatCardProps) {
  return (
    <div
      className={`rounded-xl border p-4 text-center backdrop-blur ${
        highlight
          ? "border-red-500/40 bg-red-500/15"
          : "border-white/20 bg-white/5"
      }`}
    >
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-sm font-medium text-white/80">{label}</p>
    </div>
  );
}

type MatchSectionProps = {
  title: string;
  matches: ScoreboardMatch[];
  entryNames: Map<string, string>;
  emptyText: string;
  showCountdown?: boolean;
};

function MatchSection({
  title,
  matches,
  entryNames,
  emptyText,
  showCountdown = false,
}: MatchSectionProps) {
  return (
    <section className="rounded-xl border border-white/20 bg-white/5 p-5 shadow-xl backdrop-blur">
      <h2 className="mb-4 font-display text-lg font-semibold text-white">
        {title}
      </h2>

      {matches.length === 0 ? (
        <EmptyState icon="matches" title={emptyText} />
      ) : (
        <div className="space-y-4">
          {matches.map((match) => {
            const homeName = match.home.entryId
              ? (entryNames.get(match.home.entryId) ?? match.home.name)
              : match.home.name;
            const awayName = match.away.entryId
              ? (entryNames.get(match.away.entryId) ?? match.away.name)
              : match.away.name;
            const formattedScore = formatMatchScore(match);
            const showScore = formattedScore.length > 0;
            const isLive = isLiveMatch(match.status);
            const venueAndMatchLabel = [
              formatVenueLabel(match.venueName),
              formatMatchLabel(match),
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <article
                key={match.id}
                className={`rounded-lg border px-4 py-3 ${
                  isLive
                    ? "border-red-500/30 bg-red-500/10"
                    : "border-white/10 bg-white/5"
                }`}
                aria-current={isLive ? "true" : undefined}
              >
                <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={match.status} />
                  <div className="flex flex-wrap items-center gap-2">
                    {showCountdown && match.status === "scheduled" ? (
                      <CountdownBadge targetDate={match.kickoffAt} />
                    ) : null}
                    <time
                      dateTime={match.kickoffAt.toISOString()}
                      className="whitespace-nowrap text-xs text-white/75 tabular-nums"
                    >
                      {formatKickoff(match.kickoffAt)}
                    </time>
                  </div>
                </header>
                <p className="mb-2 text-sm font-medium text-white/85 lg:hidden">
                  {venueAndMatchLabel}
                </p>
                <div
                  className={`items-center gap-3 text-lg font-semibold ${
                    showScore
                      ? "grid grid-cols-[1fr_auto_1fr]"
                      : "grid grid-cols-2"
                  }`}
                >
                  <span className="text-left">{homeName}</span>
                  {showScore ? (
                    <span className="shrink-0 whitespace-nowrap rounded-lg border border-white/20 bg-black/20 px-2.5 py-1 text-center text-lg tabular-nums sm:px-3 sm:text-xl">
                      {formattedScore}
                    </span>
                  ) : null}
                  <span className="text-right">{awayName}</span>
                </div>
                {match.highlight ? (
                  <p className="mt-2 text-sm text-white/80">
                    {match.highlight}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

type ScheduleTableProps = {
  matches: ScoreboardMatch[];
  entryNames: Map<string, string>;
};

function ScheduleTable({ matches, entryNames }: ScheduleTableProps) {
  if (matches.length === 0) {
    return (
      <div className="px-5 pb-5">
        <EmptyState
          icon="matches"
          title="Ingen kamper funnet"
          description="Prøv et annet søk eller filter"
        />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="w-full">
        <TableHead>
          <TableHeadRow>
            <TableHeaderCell className="max-sm:pr-1 max-sm:pl-3">
              Tid
            </TableHeaderCell>
            <TableHeaderCell className="hidden md:table-cell">
              Kamp
            </TableHeaderCell>
            <TableHeaderCell className="max-sm:px-1.5">
              Hjemmelag
            </TableHeaderCell>
            <TableHeaderCell className="max-sm:px-1.5">
              Bortelag
            </TableHeaderCell>
            <TableHeaderCell className="hidden lg:table-cell">
              Arena
            </TableHeaderCell>
            <TableHeaderCell align="center" className="max-sm:px-1">
              Res.
            </TableHeaderCell>
            <TableHeaderCell className="hidden sm:table-cell">
              Status
            </TableHeaderCell>
          </TableHeadRow>
        </TableHead>
        <TableBody>
          {matches.map((match) => {
            const isLive = isLiveMatch(match.status);
            const matchLabel = formatMatchLabel(match);
            return (
              <TableRow key={match.id} highlight={isLive} current={isLive}>
                <TableCell muted className="text-xs max-sm:pr-1 max-sm:pl-3">
                  <span className="hidden sm:inline">
                    {formatKickoff(match.kickoffAt)}
                  </span>
                  <span className="sm:hidden tabular-nums">
                    {formatKickoffTime(match.kickoffAt)}
                  </span>
                  {/* Stands in for the Arena (lg) and Kamp (md) columns */}
                  <span className="mt-0.5 block lg:hidden">
                    {formatVenueLabel(match.venueName)}
                  </span>
                  {matchLabel ? (
                    <span className="block whitespace-nowrap md:hidden">
                      {matchLabel}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell muted className="hidden text-xs md:table-cell">
                  {match.code ?? match.groupCode ?? "—"}
                </TableCell>
                <TableCell className="max-sm:wrap-anywhere max-sm:px-1.5 max-sm:text-[0.8125rem]">
                  {match.home.entryId
                    ? (entryNames.get(match.home.entryId) ?? match.home.name)
                    : match.home.name}
                </TableCell>
                <TableCell className="max-sm:wrap-anywhere max-sm:px-1.5 max-sm:text-[0.8125rem]">
                  {match.away.entryId
                    ? (entryNames.get(match.away.entryId) ?? match.away.name)
                    : match.away.name}
                </TableCell>
                <TableCell muted className="hidden text-xs lg:table-cell">
                  {match.venueName ?? "Ikke satt"}
                </TableCell>
                <TableCell
                  align="center"
                  className="font-semibold tabular-nums max-sm:w-px max-sm:px-1 sm:whitespace-nowrap"
                >
                  <ScheduleResult match={match} />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StatusBadge status={match.status} compact />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Match result that can wrap on phones, but only between its parts:
 * "1 – 1", "(ESP)" and "4–3 str.".
 */
function ScheduleResult({ match }: { match: ScoreboardMatch }) {
  const [score, ...details] = (formatMatchScore(match) || "—")
    .replace(" (", "\n(")
    .replace(") ", ")\n")
    .split("\n");

  return (
    <>
      <span className="whitespace-nowrap">{score}</span>
      {details.map((detail) => (
        <Fragment key={detail}>
          {" "}
          <span className="whitespace-nowrap max-sm:text-xs">{detail}</span>
        </Fragment>
      ))}
    </>
  );
}

type StandingsTableContentProps = {
  standings: ScoreboardStanding[];
  entryNames: Map<string, string>;
};

function StandingsTableContent({
  standings,
  entryNames,
}: StandingsTableContentProps) {
  if (standings.length === 0) {
    return (
      <div className="p-5">
        <EmptyState icon="standings" title="Ingen tabell tilgjengelig enda" />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHead>
          <TableHeadRow>
            <TableHeaderCell className="px-3 sm:px-5">#</TableHeaderCell>
            <TableHeaderCell className="px-2 sm:px-5">Lag</TableHeaderCell>
            <TableHeaderCell align="center" className="px-2 sm:px-3">
              K
            </TableHeaderCell>
            <TableHeaderCell
              align="center"
              className="hidden px-3 sm:table-cell"
            >
              V
            </TableHeaderCell>
            <TableHeaderCell
              align="center"
              className="hidden px-3 sm:table-cell"
            >
              U
            </TableHeaderCell>
            <TableHeaderCell
              align="center"
              className="hidden px-3 sm:table-cell"
            >
              T
            </TableHeaderCell>
            <TableHeaderCell
              align="center"
              className="hidden px-3 md:table-cell"
            >
              Mål
            </TableHeaderCell>
            <TableHeaderCell align="center" className="px-2 sm:px-3">
              +/-
            </TableHeaderCell>
            <TableHeaderCell align="center" className="px-3 sm:px-4">
              P
            </TableHeaderCell>
          </TableHeadRow>
        </TableHead>
        <TableBody>
          {standings.map((row, index) => (
            <TableRow key={row.entryId} index={index}>
              <TableCell className="px-3 font-semibold sm:px-5">
                {row.position}
              </TableCell>
              <TableCell className="px-2 font-medium sm:px-5">
                {entryNames.get(row.entryId) ?? row.entryId}
              </TableCell>
              <TableCell align="center" className="px-2 sm:px-3">
                {row.played}
              </TableCell>
              <TableCell align="center" className="hidden px-3 sm:table-cell">
                {row.won}
              </TableCell>
              <TableCell align="center" className="hidden px-3 sm:table-cell">
                {row.drawn}
              </TableCell>
              <TableCell align="center" className="hidden px-3 sm:table-cell">
                {row.lost}
              </TableCell>
              <TableCell align="center" className="hidden px-3 md:table-cell">
                {row.goalsFor} – {row.goalsAgainst}
              </TableCell>
              <TableCell align="center" className="px-2 sm:px-3">
                {row.goalDifference > 0
                  ? `+${row.goalDifference}`
                  : row.goalDifference}
              </TableCell>
              <TableCell align="center" className="px-3 font-semibold sm:px-4">
                {row.points}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type TopScorersContentProps = {
  scorers: ScoreboardTopScorer[];
  entryNames: Map<string, string>;
};

function TopScorersContent({ scorers, entryNames }: TopScorersContentProps) {
  // Show all scorers - no limit
  const rows = scorers;

  if (rows.length === 0) {
    return (
      <div className="p-5">
        <EmptyState
          icon="scorers"
          title="Ingen mål registrert enda"
          description="Spillere vises når kampene starter"
        />
      </div>
    );
  }

  return (
    <ul className="divide-y divide-white/5 p-5">
      {rows.map((player, index) => (
        <li
          key={`${player.entryId}-${player.personId}`}
          className="flex items-center justify-between py-3"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-bold">
              {index + 1}
            </span>
            <div>
              <p className="font-semibold">
                {player.name || "Navn mangler"}
                {player.jerseyNumber ? ` (#${player.jerseyNumber})` : ""}
              </p>
              <p className="text-xs text-white/60">
                {entryNames.get(player.entryId) ?? player.entryId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <StatPill label="Mål" value={player.goals} />
            {player.assists > 0 ? (
              <StatPill label="Assist" value={player.assists} />
            ) : null}
            {player.yellowCards > 0 ? (
              <StatPill
                label="Gule"
                value={player.yellowCards}
                variant="warning"
              />
            ) : null}
            {player.redCards > 0 ? (
              <StatPill label="Røde" value={player.redCards} variant="danger" />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

type StatPillProps = {
  label: string;
  value: number;
  variant?: "default" | "warning" | "danger";
};

function StatPill({ label, value, variant = "default" }: StatPillProps) {
  const variantClasses = {
    default: "border-white/20 bg-white/10",
    warning: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
    danger: "border-red-500/30 bg-red-500/10 text-red-300",
  };

  return (
    <div
      className={`min-w-[3rem] rounded-lg border px-3 py-1 text-center text-xs font-semibold ${variantClasses[variant]}`}
    >
      <p className="text-white/60">{label}</p>
      <p className="text-lg">{value}</p>
    </div>
  );
}
