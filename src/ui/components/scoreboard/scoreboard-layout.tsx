"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useScoreboardPoll } from "@/ui/hooks/useScoreboardPoll";
import { JulemodusBigScreen, JulemodusPublicView } from "./julemodus/julemodus";
import { FullHdFrame, ScoreboardBackground } from "./scoreboard-backdrop";
import {
  ConnectionStatusIndicator,
  ModeToggle,
  ThemeControls,
} from "./scoreboard-controls";
import {
  useAutoHideControls,
  useConnectionStatus,
  useCountdown,
  useHighlightAnimation,
  usePersistedMode,
  usePersistedTheme,
  useUrlParams,
} from "./scoreboard-hooks";
import { LandingLayout } from "./scoreboard-landing";
import { ScreenLayout } from "./scoreboard-screen";
import type {
  MatchSortOption,
  MatchStatusFilter,
  ScoreboardScreenProps,
  ScreenLayoutProps,
} from "./scoreboard-ui-types";
import {
  deriveOverlayMessage,
  deriveScheduleSummary,
  deriveSeasonTheme,
  deriveVenueSummary,
} from "./scoreboard-utils";

type ProvidersProps = {
  children: React.ReactNode;
};

export function ScoreboardProviders({ children }: ProvidersProps) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function ScoreboardScreen({
  initialData,
  competitionSlug,
  editionSlug,
}: ScoreboardScreenProps) {
  const params = useParams<{
    competitionSlug?: string;
    editionSlug?: string;
  }>();
  const searchParams = useSearchParams();
  const urlParams = useUrlParams();

  const resolvedCompetitionSlug =
    params?.competitionSlug ??
    competitionSlug ??
    initialData.edition.competitionSlug ??
    null;
  const resolvedEditionSlug =
    params?.editionSlug ?? editionSlug ?? initialData.edition.slug;

  const query = useScoreboardPoll({
    competitionSlug: resolvedCompetitionSlug ?? undefined,
    editionSlug: resolvedEditionSlug,
    initialData,
  });

  const data = query.data ?? initialData;
  const overlayText = useMemo(() => deriveOverlayMessage(data), [data]);
  const highlightAnimating = useHighlightAnimation(overlayText);
  const showTopScorers = useMemo(
    () => data.rotation.includes("top_scorers"),
    [data.rotation],
  );

  // Mode state
  const [mode, setMode] = usePersistedMode();
  const controlsVisible = useAutoHideControls(mode);

  // Apply URL param mode override on mount
  useEffect(() => {
    if (urlParams.mode) {
      setMode(urlParams.mode);
    }
  }, [urlParams.mode, setMode]);

  // Theme state
  const themeOverrideParam =
    searchParams?.get("theme") ?? urlParams.theme ?? null;
  const { themePreference, setThemePreference, themeSource, setThemeSource } =
    usePersistedTheme(themeOverrideParam);

  // Memoize season derivation to avoid recalculating on every render
  const seasonFromPreference = useMemo(() => {
    if (themePreference === "auto") {
      return deriveSeasonTheme(new Date());
    }
    return themePreference;
  }, [themePreference]);

  const useSeasonTheme = themeSource === "season";
  const isJulemodus = useSeasonTheme && seasonFromPreference === "christmas";

  // Landing mode filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<MatchStatusFilter>("all");
  const [sortOption, setSortOption] = useState<MatchSortOption>("time");

  // Connection status
  const connectionStatus = useConnectionStatus(
    query.isFetching,
    query.isError,
    query.dataUpdatedAt,
  );
  const lastUpdated = query.dataUpdatedAt
    ? new Date(query.dataUpdatedAt)
    : null;

  // Countdown ticker for upcoming matches
  const nextMatch = useMemo(() => {
    const upcoming = data.matches
      .filter((m) => m.status === "scheduled")
      .sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime());
    return upcoming[0] ?? null;
  }, [data.matches]);
  useCountdown(nextMatch?.kickoffAt ?? null, 30000);

  // Derived data
  const theme = data.edition.scoreboardTheme;
  const entryNames = useMemo(
    () => new Map(data.entries.map((entry) => [entry.id, entry.name])),
    [data.entries],
  );
  const scheduleSummary = useMemo(
    () => deriveScheduleSummary(data.matches),
    [data.matches],
  );
  const startsAtSummary = useMemo(() => {
    const startsAt = data.edition.startsAt;
    if (!startsAt || !Number.isFinite(startsAt.getTime())) {
      return null;
    }
    return new Intl.DateTimeFormat("nb-NO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: data.edition.timezone || "Europe/Oslo",
    }).format(startsAt);
  }, [data.edition.startsAt, data.edition.timezone]);
  const venueSummary = useMemo(
    () => deriveVenueSummary(data.matches),
    [data.matches],
  );
  const headerMeta = useMemo(() => {
    const parts: string[] = [];
    if (scheduleSummary) {
      parts.push(`Dato: ${scheduleSummary}`);
    } else if (startsAtSummary) {
      parts.push(`Turneringsstart: ${startsAtSummary}`);
    }
    if (venueSummary) {
      parts.push(`Arena: ${venueSummary}`);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [scheduleSummary, startsAtSummary, venueSummary]);

  const hasHighlight = Boolean(
    data.overlayMessage || data.matches.find((match) => match.highlight),
  );

  const screenProps: ScreenLayoutProps = {
    overlayText,
    hasHighlight,
    highlightAnimating,
    showTopScorers,
    matches: data.matches,
    standings: data.standings,
    tables: data.tables,
    scorers: data.topScorers,
    entryNames,
  };
  const { competitionName, label } = data.edition;
  const screenTitle = label.includes(competitionName)
    ? label
    : `${competitionName} ${label}`;

  const content = (
    <div
      className={`mx-auto text-white ${
        mode === "screen"
          ? "w-full max-w-[1920px]"
          : "max-w-[1400px] px-4 py-10 sm:px-6 lg:px-8 2xl:max-w-[1680px]"
      }`}
    >
      {/* Header */}
      <header
        className={`transition-opacity duration-300 ${
          mode === "screen" && !controlsVisible
            ? "pointer-events-none opacity-0"
            : "opacity-100"
        } ${
          mode === "screen"
            ? "flex items-center justify-between border-b border-white/20 px-6 py-3"
            : "mb-8 grid gap-2 border-b border-white/20 pb-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
        }`}
      >
        <div
          className={
            mode === "screen" ? "flex min-w-0 items-center gap-4" : "space-y-2"
          }
        >
          {mode === "screen" ? (
            <>
              {/* One line each, so a long name does not make the header taller */}
              <div className="xl:max-w-64 xl:shrink-0">
                <h1 className="font-display text-xl font-bold leading-tight tracking-tight xl:truncate">
                  {data.edition.competitionName}
                </h1>
                <p className="text-sm text-white/85 xl:truncate">
                  {data.edition.label}
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
                {headerMeta ? <span>{headerMeta}</span> : null}
                <span>
                  Oppdateres hvert {data.edition.scoreboardRotationSeconds}{" "}
                  sekunder
                </span>
                <ConnectionStatusIndicator
                  status={connectionStatus}
                  lastUpdated={lastUpdated}
                  timeZone={data.edition.timezone || "Europe/Oslo"}
                />
              </div>
            </>
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {data.edition.competitionName}
              </h1>
              <p className="text-lg font-medium text-white/90">
                {data.edition.label}
              </p>
              {headerMeta ? (
                <p className="text-sm text-white/85">{headerMeta}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
                <span>
                  Oppdateres hvert {data.edition.scoreboardRotationSeconds}{" "}
                  sekunder
                </span>
                <ConnectionStatusIndicator
                  status={connectionStatus}
                  lastUpdated={lastUpdated}
                  timeZone={data.edition.timezone || "Europe/Oslo"}
                />
              </div>
              {resolvedCompetitionSlug ? (
                <div className="flex flex-wrap items-center gap-4 pt-1 text-sm font-medium text-white/90">
                  <Link
                    href={`/competitions/${resolvedCompetitionSlug}` as Route}
                    className="underline-offset-4 hover:text-white hover:underline"
                  >
                    Om turneringen &amp; tidligere utgaver →
                  </Link>
                  {data.edition.hasRules && resolvedEditionSlug ? (
                    <Link
                      href={
                        `/competitions/${resolvedCompetitionSlug}/${resolvedEditionSlug}/rules` as Route
                      }
                      className="underline-offset-4 hover:text-white hover:underline"
                    >
                      Kampregler / reglement →
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div
          className={`flex flex-wrap items-center gap-2 ${
            // One line, so a hidden header takes no more height than it needs
            mode === "screen" ? "xl:shrink-0 xl:flex-nowrap" : ""
          }`}
        >
          <ModeToggle mode={mode} onChange={setMode} />
          <ThemeControls
            source={themeSource}
            onSourceChange={setThemeSource}
            season={themePreference}
            onSeasonChange={setThemePreference}
            showSeason={useSeasonTheme}
          />
        </div>
      </header>

      {/* Main Content */}
      <div
        id={mode === "screen" ? "screen-panel" : "landing-panel"}
        role="tabpanel"
        aria-labelledby={mode === "screen" ? "screen-tab" : "landing-tab"}
      >
        {mode === "screen" ? (
          isJulemodus ? (
            <JulemodusBigScreen
              {...screenProps}
              title={screenTitle}
              timeZone={data.edition.timezone || "Europe/Oslo"}
              plain={<ScreenLayout {...screenProps} />}
            />
          ) : (
            <ScreenLayout {...screenProps} />
          )
        ) : (
          <LandingLayout
            data={data}
            entryNames={entryNames}
            hasHighlight={hasHighlight}
            overlayText={overlayText}
            showTopScorers={showTopScorers}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            sortOption={sortOption}
            onSortOptionChange={setSortOption}
            connectionStatus={connectionStatus}
            lastUpdated={lastUpdated}
            isLoading={query.isLoading}
          />
        )}
      </div>
    </div>
  );

  return (
    <div
      className="scoreboard-root relative min-h-screen"
      data-julemodus={isJulemodus ? mode : undefined}
    >
      <ScoreboardBackground
        primaryColor={theme.primaryColor}
        secondaryColor={theme.secondaryColor}
        backgroundImageUrl={theme.backgroundImageUrl}
        useSeasonTheme={useSeasonTheme}
        season={seasonFromPreference}
      />
      <div className="relative z-10">
        {mode === "screen" ? (
          <FullHdFrame>{content}</FullHdFrame>
        ) : isJulemodus ? (
          <JulemodusPublicView matches={data.matches} entryNames={entryNames}>
            {content}
          </JulemodusPublicView>
        ) : (
          content
        )}
      </div>
    </div>
  );
}

export { LandingLayout } from "./scoreboard-landing";
// Re-export for backwards compatibility
export { ScreenLayout } from "./scoreboard-screen";
