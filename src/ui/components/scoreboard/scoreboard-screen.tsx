"use client";

import { type CSSProperties, useMemo } from "react";
import {
  EmptyState,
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
  ScoreboardGroupTable,
  ScoreboardMatch,
  ScoreboardStanding,
  ScoreboardTopScorer,
  ScreenLayoutProps,
} from "./scoreboard-ui-types";
import {
  SCREEN_DENSE_TABLES_FROM,
  SCREEN_GROUP_TABLES_LIMIT,
  SCREEN_STANDINGS_LIMIT,
  SCREEN_TOP_SCORERS_LIMIT,
} from "./scoreboard-ui-types";
import {
  formatKickoffTime,
  formatMatchLabel,
  formatMatchScore,
  formatVenueLabel,
  isLiveMatch,
  measureStandings,
  selectScreenMatches,
} from "./scoreboard-utils";

// Text on the big screen follows the viewport, so the same rows fit on a 1080p
// TV, on a PC that scales it to 1280x720 and in a browser window that is not in
// full screen. The 14rem stands for what does not scale: header, gaps, borders.
// It stops at the 1080p size because the layout is 1920 px wide at most.
const SCREEN_TEXT_CLASS =
  "xl:text-[length:min(1.5rem,(100vh-14rem)*0.028,1.25vw)]";
// The tables size themselves from the text above, not from the compact variant.
const SCREEN_TABLE_CLASS =
  "xl:text-[length:1em] xl:[&_thead_tr]:text-[length:0.7em] xl:[&_td]:px-[0.35em] xl:[&_td]:py-[0.25em] xl:[&_th]:px-[0.5em] xl:[&_th]:py-[0.35em]";
// Nobody scrolls the column of group tables, so its text shrinks when there are
// too many rows for the screen. The 6.5rem is the header and the
// padding around the column, and the 0.5rem is the gap after each table.
const SCREEN_STANDINGS_TEXT_CLASS =
  "xl:text-[length:min(0.82em,(100vh-var(--screen-reserved,6.5rem)-var(--standings-tables)*0.5rem)/var(--standings-height))]";
const SCREEN_HEADING_CLASS =
  "text-xs font-bold text-white xl:text-[length:0.85em]";

export function ScreenLayout({
  overlayText,
  hasHighlight,
  highlightAnimating,
  showTopScorers = true,
  matches,
  standings,
  tables,
  scorers,
  entryNames,
}: ScreenLayoutProps) {
  const showBanner = hasHighlight && overlayText.length > 0;
  const { live, upcoming, results } = useMemo(
    () => selectScreenMatches(matches, showBanner),
    [matches, showBanner],
  );
  const visibleStandings = useMemo(
    () => standings.slice(0, SCREEN_STANDINGS_LIMIT),
    [standings],
  );
  const visibleScorers = useMemo(
    () => scorers.slice(0, SCREEN_TOP_SCORERS_LIMIT),
    [scorers],
  );
  const visibleTables = useMemo(
    () => tables.slice(0, SCREEN_GROUP_TABLES_LIMIT),
    [tables],
  );
  const standingsSize = useMemo(
    () =>
      measureStandings(
        visibleTables.length > 0
          ? visibleTables.map((table) => table.standings.length)
          : [visibleStandings.length],
        visibleTables.length >= SCREEN_DENSE_TABLES_FROM,
      ),
    [visibleTables, visibleStandings],
  );
  const scheduledCount = useMemo(
    () => matches.filter((match) => match.status === "scheduled").length,
    [matches],
  );

  return (
    <div className={`flex flex-col gap-2 px-4 py-3 ${SCREEN_TEXT_CLASS}`}>
      {/* Highlight Banner */}
      {showBanner ? (
        <div
          aria-live="polite"
          className={`rounded-lg border border-white/40 bg-white/15 px-3 py-1.5 text-center shadow-lg backdrop-blur transition-opacity duration-300 ${
            highlightAnimating ? "scoreboard-animate-slide-in-down" : ""
          }`}
        >
          <p className="text-base font-bold leading-snug xl:text-[length:1.1em]">
            {overlayText}
          </p>
        </div>
      ) : null}

      {/* Main Layout - balanced 3-column grid so standings team names stay legible */}
      <div
        className={`grid grid-cols-1 gap-3 ${
          showTopScorers
            ? "xl:grid-cols-[minmax(0,1.9fr)_minmax(0,0.95fr)_minmax(0,0.65fr)]"
            : "xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]"
        }`}
      >
        {/* Matches - live first, then the next ones, then recent results */}
        <div className="flex min-w-0 flex-col gap-2">
          {live.length > 0 ? (
            <div
              className={`grid gap-2 ${live.length > 1 ? "md:grid-cols-2" : ""}`}
            >
              {live.map((match) => (
                <LiveMatchCard
                  key={match.id}
                  match={match}
                  entryNames={entryNames}
                  bannerText={showBanner ? overlayText : ""}
                />
              ))}
            </div>
          ) : null}
          {upcoming.length > 0 || matches.length === 0 ? (
            <ScreenMatchesTable
              title={
                upcoming.length < scheduledCount
                  ? `Neste kamper (${upcoming.length} av ${scheduledCount})`
                  : "Neste kamper"
              }
              matches={upcoming}
              entryNames={entryNames}
            />
          ) : null}
          {results.length > 0 ? (
            <ScreenMatchesTable
              title="Siste resultater"
              matches={results}
              entryNames={entryNames}
              showScore
            />
          ) : null}
        </div>

        {/* Standings - sticky */}
        <div className="min-w-0">
          <div
            className={`sticky top-3 max-h-[calc(100vh-1rem)] space-y-2 overflow-auto xl:max-h-[calc(100vh-6.5rem)] ${SCREEN_STANDINGS_TEXT_CLASS}`}
            style={
              {
                "--standings-tables": standingsSize.tables,
                "--standings-height": standingsSize.heightEm,
              } as CSSProperties
            }
          >
            {visibleTables.length > 0 ? (
              <ScreenGroupTables
                tables={visibleTables}
                entryNames={entryNames}
              />
            ) : (
              <ScreenStandingsTable
                standings={visibleStandings}
                entryNames={entryNames}
              />
            )}
          </div>
        </div>

        {/* Top Scorers - sticky */}
        {showTopScorers ? (
          <div className="min-w-0">
            <div className="sticky top-3 max-h-[calc(100vh-1rem)] overflow-auto xl:max-h-[calc(100vh-6.5rem)] xl:text-[length:0.82em]">
              <ScreenTopScorersTable
                scorers={visibleScorers}
                entryNames={entryNames}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type LiveMatchCardProps = {
  match: ScoreboardMatch;
  entryNames: Map<string, string>;
  bannerText: string;
};

function LiveMatchCard({ match, entryNames, bannerText }: LiveMatchCardProps) {
  const matchInfo = [
    formatVenueLabel(match.venueName),
    formatKickoffTime(match.kickoffAt),
    formatMatchLabel(match),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      className="relative overflow-hidden rounded-xl border border-red-500/35 bg-gradient-to-br from-red-950/45 to-red-900/25 px-3.5 py-2.5 shadow-lg backdrop-blur"
      aria-current="true"
    >
      {/* Match Info + Live Indicator (clean flex header, zero overlap) */}
      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-white/80 xl:text-[length:0.8em] xl:[&_output]:text-[length:0.8em]">
        <span className="truncate">{matchInfo}</span>
        <StatusBadge status={match.status} compact />
      </div>

      {/* Teams and Score - one line per team, so long names keep their width */}
      <LiveMatchSide side={match.home} entryNames={entryNames} />
      <LiveMatchSide side={match.away} entryNames={entryNames} />
      <p className="sr-only">{formatMatchScore(match)}</p>

      {/* Highlight - skipped when the banner already shows the same text */}
      {match.highlight && match.highlight !== bannerText ? (
        <p className="mt-1 text-center text-xs text-white/85 xl:text-[length:0.8em]">
          {match.highlight}
        </p>
      ) : null}
    </article>
  );
}

type LiveMatchSideProps = {
  side: ScoreboardMatch["home"];
  entryNames: Map<string, string>;
};

function LiveMatchSide({ side, entryNames }: LiveMatchSideProps) {
  const name = side.entryId
    ? (entryNames.get(side.entryId) ?? side.name)
    : side.name;

  return (
    <div className="flex items-baseline justify-between gap-3 text-lg font-bold leading-tight xl:text-[length:1.35em]">
      <p className="min-w-0 truncate">{name}</p>
      <p className="shrink-0 tabular-nums" aria-hidden="true">
        {side.score + (side.extraTime ?? 0)}
        {side.penalties != null ? (
          <span className="text-white/80"> ({side.penalties})</span>
        ) : null}
      </p>
    </div>
  );
}

type ScreenMatchesTableProps = {
  title: string;
  matches: ScoreboardMatch[];
  entryNames: Map<string, string>;
  showScore?: boolean;
};

function ScreenMatchesTable({
  title,
  matches,
  entryNames,
  showScore = false,
}: ScreenMatchesTableProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-white/20 bg-white/5 shadow-xl backdrop-blur">
      <div className="border-b border-white/10 px-3 py-1">
        <h2 className={SCREEN_HEADING_CLASS}>{title}</h2>
      </div>
      <div>
        <Table variant="compact" fixed className={SCREEN_TABLE_CLASS}>
          <TableHead sticky>
            <TableHeadRow variant="compact">
              <TableHeaderCell variant="compact" className="w-[25%] md:w-[8%]">
                Tid
              </TableHeaderCell>
              <TableHeaderCell
                variant="compact"
                width="14%"
                className="hidden md:table-cell"
              >
                Kamp
              </TableHeaderCell>
              <TableHeaderCell
                variant="compact"
                width="9%"
                className="hidden md:table-cell"
              >
                Arena
              </TableHeaderCell>
              <TableHeaderCell variant="compact">Hjemmelag</TableHeaderCell>
              <TableHeaderCell variant="compact">Bortelag</TableHeaderCell>
              {showScore ? (
                <TableHeaderCell variant="compact" width="19%" align="center">
                  Res.
                </TableHeaderCell>
              ) : null}
            </TableHeadRow>
          </TableHead>
          <TableBody>
            {matches.length === 0 ? (
              <tr>
                <TableCell variant="compact" colSpan={5} className="py-8">
                  <EmptyState
                    icon="matches"
                    title="Ingen kamper registrert enda"
                    description="Kamper vises her når de er lagt til"
                  />
                </TableCell>
              </tr>
            ) : (
              matches.map((match, index) => {
                const isLive = isLiveMatch(match.status);
                const matchLabel = formatMatchLabel(match);
                return (
                  <TableRow
                    key={match.id}
                    index={index}
                    highlight={isLive}
                    current={isLive}
                  >
                    <TableCell variant="compact" muted>
                      {formatKickoffTime(match.kickoffAt)}
                      {/* Stands in for the Kamp and Arena columns */}
                      <span className="block truncate text-xs md:hidden">
                        {formatVenueLabel(match.venueName)}
                      </span>
                      {matchLabel ? (
                        <span className="block truncate text-xs md:hidden">
                          {matchLabel}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell
                      variant="compact"
                      muted
                      truncate
                      className="hidden md:table-cell"
                    >
                      {match.code ?? match.groupCode ?? "—"}
                    </TableCell>
                    <TableCell
                      variant="compact"
                      muted
                      truncate
                      className="hidden md:table-cell"
                    >
                      {match.venueName ?? "—"}
                    </TableCell>
                    <TableCell
                      variant="compact"
                      truncate
                      className="font-medium"
                    >
                      {match.home.entryId
                        ? (entryNames.get(match.home.entryId) ??
                          match.home.name)
                        : match.home.name}
                    </TableCell>
                    <TableCell
                      variant="compact"
                      truncate
                      className="font-medium"
                    >
                      {match.away.entryId
                        ? (entryNames.get(match.away.entryId) ??
                          match.away.name)
                        : match.away.name}
                    </TableCell>
                    {showScore ? (
                      <TableCell
                        variant="compact"
                        align="center"
                        bold
                        className="tabular-nums md:whitespace-nowrap xl:text-[length:0.9em]"
                      >
                        {formatMatchScore(match) || "—"}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

type ScreenGroupTablesProps = {
  tables: ScoreboardGroupTable[];
  entryNames: Map<string, string>;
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

  return `${code} · ${name}`;
}

function ScreenGroupTables({ tables, entryNames }: ScreenGroupTablesProps) {
  return (
    <div className="flex flex-col gap-2">
      {tables.map((table) => (
        <ScreenStandingsTable
          key={table.groupId}
          title={formatGroupTitle(table.groupCode, table.groupName)}
          dense={tables.length >= SCREEN_DENSE_TABLES_FROM}
          standings={table.standings}
          entryNames={entryNames}
        />
      ))}
    </div>
  );
}

type ScreenStandingsTableProps = {
  standings: ScoreboardStanding[];
  entryNames: Map<string, string>;
  title?: string;
  /** Saves a line per table by using the title as the heading of the teams. */
  dense?: boolean;
};

function ScreenStandingsTable({
  standings,
  entryNames,
  title = "Tabell",
  dense = false,
}: ScreenStandingsTableProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-white/20 bg-white/5 shadow-xl backdrop-blur">
      {dense ? null : (
        <div className="border-b border-white/10 px-2 py-1">
          <h2 className={SCREEN_HEADING_CLASS}>{title}</h2>
        </div>
      )}
      <div className="overflow-auto">
        <Table variant="compact" fixed className={SCREEN_TABLE_CLASS}>
          <TableHead sticky>
            <TableHeadRow variant="compact">
              <TableHeaderCell variant="compact" width="12%">
                #
              </TableHeaderCell>
              <TableHeaderCell variant="compact">
                {dense ? (
                  <h2 className="truncate text-xs font-bold text-white xl:text-[length:1.3em]">
                    {title}
                  </h2>
                ) : (
                  "Lag"
                )}
              </TableHeaderCell>
              <TableHeaderCell variant="compact" width="14%" align="center">
                K
              </TableHeaderCell>
              <TableHeaderCell variant="compact" width="16%" align="center">
                +/-
              </TableHeaderCell>
              <TableHeaderCell variant="compact" width="14%" align="center">
                P
              </TableHeaderCell>
            </TableHeadRow>
          </TableHead>
          <TableBody>
            {standings.length === 0 ? (
              <tr>
                <TableCell
                  variant="compact"
                  colSpan={5}
                  align="center"
                  className="py-2 text-xs text-white/50"
                >
                  Ingen tabell enda
                </TableCell>
              </tr>
            ) : (
              standings.map((row, index) => (
                <TableRow key={row.entryId} index={index}>
                  <TableCell variant="compact" bold>
                    {row.position}
                  </TableCell>
                  <TableCell variant="compact" truncate className="font-medium">
                    {entryNames.get(row.entryId) ?? row.entryId}
                  </TableCell>
                  <TableCell variant="compact" align="center" muted>
                    {row.played}
                  </TableCell>
                  <TableCell variant="compact" align="center" muted>
                    {row.goalDifference > 0
                      ? `+${row.goalDifference}`
                      : row.goalDifference}
                  </TableCell>
                  <TableCell variant="compact" align="center" bold>
                    {row.points}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

type ScreenTopScorersTableProps = {
  scorers: ScoreboardTopScorer[];
  entryNames: Map<string, string>;
};

function ScreenTopScorersTable({
  scorers,
  entryNames,
}: ScreenTopScorersTableProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-white/20 bg-white/5 shadow-xl backdrop-blur">
      <div className="border-b border-white/10 px-2 py-1">
        <h2 className={SCREEN_HEADING_CLASS}>Toppscorere</h2>
      </div>
      <div>
        {scorers.length === 0 ? (
          <div className="py-2">
            <EmptyState icon="scorers" title="Ingen mål enda" />
          </div>
        ) : (
          // Fixed, so a long name is cut short instead of pushing the goals out
          <Table variant="compact" fixed className={SCREEN_TABLE_CLASS}>
            <TableHead sticky>
              <TableHeadRow variant="compact">
                <TableHeaderCell variant="compact">Spiller</TableHeaderCell>
                <TableHeaderCell variant="compact" width="20%" align="center">
                  Mål
                </TableHeaderCell>
              </TableHeadRow>
            </TableHead>
            <TableBody>
              {scorers.map((player, index) => (
                <TableRow
                  key={`${player.entryId}-${player.personId}`}
                  index={index}
                >
                  <TableCell variant="compact">
                    <p className="truncate font-medium text-xs leading-tight xl:text-[length:1em]">
                      {player.name || "Ukjent"}
                      {player.jerseyNumber ? ` (#${player.jerseyNumber})` : ""}
                    </p>
                    <p className="truncate text-[0.65rem] text-white/50 leading-tight mt-0.5 xl:text-[length:0.75em]">
                      {entryNames.get(player.entryId) ?? ""}
                    </p>
                  </TableCell>
                  <TableCell
                    variant="compact"
                    align="center"
                    bold
                    className="text-base xl:text-[length:1.1em]"
                  >
                    {player.goals}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}
