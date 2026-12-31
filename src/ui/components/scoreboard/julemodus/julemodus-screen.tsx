"use client";

import "./julemodus.css";
import "./julemodus-screen.css";

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import type {
  ScoreboardMatch,
  ScoreboardStanding,
  ScoreboardTopScorer,
  ScreenLayoutProps,
} from "../scoreboard-ui-types";
import {
  formatKickoffTime,
  formatVenueLabel,
  isLiveMatch,
} from "../scoreboard-utils";
import { Confetti, Ground, Lights } from "./julemodus-decorations";
import { Nisse, VarReindeer } from "./julemodus-figures";
import { JULEMODUS_FONT_CLASS } from "./julemodus-fonts";
import { useRotatingJoke } from "./julemodus-jokes";
import { JULEMODUS_KNIT_STYLE } from "./julemodus-knit";
import {
  type KnockoutRound,
  planScreen,
  shortMatchLabel,
  totalGoals,
  winningSide,
} from "./julemodus-plan";
import {
  type CelebratedGoal,
  useGoalCelebration,
} from "./use-goal-celebration";

const GROUP_SCORERS = 8;
const KNOCKOUT_SCORERS = 12;
const MAX_STANDINGS = 12;
const MAX_TABLES = 6;
const CLOCK_INTERVAL_MS = 5_000;

export type JulemodusScreenProps = ScreenLayoutProps & {
  title: string;
  timeZone: string;
};

type Side = ScoreboardMatch["home"];
type NameOf = (side: Side) => string;

/**
 * The big screen as a knitted jumper with felt patches: a complete design of
 * its own, on the same data as the normal one. Every size hangs on one unit
 * that follows the window, so 720p and 1080p show exactly the same picture.
 */
export function JulemodusScreen({
  title,
  timeZone,
  overlayText,
  matches,
  standings,
  tables,
  scorers,
  showTopScorers = true,
  entryNames,
}: JulemodusScreenProps) {
  const goal = useGoalCelebration(matches, entryNames);
  const plan = useMemo(() => planScreen(matches, tables), [matches, tables]);
  const nameOf: NameOf = (side) =>
    entryNames.get(side.entryId ?? "") ?? side.name;

  const groups =
    tables.length > 0
      ? tables.slice(0, MAX_TABLES).map((table) => ({
          id: table.groupId,
          title: groupTitle(table.groupName?.trim() || table.groupCode),
          standings: table.standings,
        }))
      : [
          {
            id: "all",
            title: "Tabell",
            standings: standings.slice(0, MAX_STANDINGS),
          },
        ];
  const columns = groups.length > 4 ? 3 : Math.min(groups.length, 2);
  const visibleScorers = showTopScorers ? scorers : [];

  return (
    <div
      className={`xmas-screen ${JULEMODUS_FONT_CLASS}`}
      data-goal={goal ? "" : undefined}
      style={JULEMODUS_KNIT_STYLE}
    >
      <div aria-hidden="true" className="xmas-snow" />
      <Lights />
      {goal ? <Confetti key={goal.key} /> : null}

      <Collar
        title={title}
        timeZone={timeZone}
        message={overlayText}
        goal={goal}
      />

      <Heroes
        kind={plan.heroKind}
        matches={plan.heroes}
        nameOf={nameOf}
        timeZone={timeZone}
        scoringMatchId={goal?.matchId}
      />

      <div className={`xmas-body xmas-body--${plan.phase}`}>
        {plan.phase === "knockout" ? (
          <>
            <Rounds rounds={plan.rounds} nameOf={nameOf} timeZone={timeZone} />
            <div className="xmas-column">
              {visibleScorers.length > 0 ? (
                <Scorers
                  scorers={visibleScorers.slice(0, KNOCKOUT_SCORERS)}
                  entryNames={entryNames}
                />
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="xmas-column">
              <div
                className="xmas-groups"
                data-columns={columns}
                style={
                  {
                    "--columns": columns,
                    ...measureGroups(groups, columns),
                  } as CSSProperties
                }
              >
                {groups.map((group) => (
                  <GroupTable
                    key={group.id}
                    title={group.title}
                    standings={group.standings}
                    entryNames={entryNames}
                    fits={columns > 2 ? 11 : 21}
                  />
                ))}
              </div>
              {visibleScorers.length > 0 ? (
                <Scorers
                  scorers={visibleScorers.slice(0, GROUP_SCORERS)}
                  entryNames={entryNames}
                  wide
                />
              ) : null}
            </div>
            <div className="xmas-column">
              <MatchList
                title="Neste kamper"
                matches={plan.upcoming}
                nameOf={nameOf}
                timeZone={timeZone}
              />
              <MatchList
                title="Siste resultater"
                matches={plan.results}
                nameOf={nameOf}
                timeZone={timeZone}
                green
              />
            </div>
          </>
        )}
      </div>

      <Ground goal={goal} />
    </div>
  );
}

function groupTitle(name: string): string {
  return /^gruppe\s/iu.test(name) ? name : `Gruppe ${name}`;
}

/** Rows of tables and rows of teams, so the rows can share the height. */
function measureGroups(
  groups: { standings: unknown[] }[],
  columns: number,
): Record<string, number> {
  let lines = 0;
  let teams = 0;
  for (let first = 0; first < groups.length; first += columns) {
    lines += 1;
    teams += Math.max(
      1,
      ...groups
        .slice(first, first + columns)
        .map((group) => group.standings.length),
    );
  }
  return { "--lines": lines, "--teams": teams };
}

type FitProps = {
  text: string;
  /** Characters that fit at full size. Longer texts get smaller letters. */
  fits: number;
  className?: string;
};

function Fit({ text, fits, className = "" }: FitProps) {
  const scale = Math.max(0.6, Math.min(1, fits / Math.max(text.length, 1)));
  return (
    <span
      className={`xmas-fit ${className}`}
      style={{ "--fit": scale.toFixed(2) } as CSSProperties}
    >
      <span>{text}</span>
    </span>
  );
}

type CollarProps = {
  title: string;
  timeZone: string;
  message: string;
  goal: CelebratedGoal | null;
};

function Collar({ title, timeZone, message, goal }: CollarProps) {
  const joke = useRotatingJoke();
  const now = useClock();

  return (
    <div className="xmas-collar">
      <h1 className="xmas-title">
        <Fit text={title} fits={22} />
      </h1>
      <Nisse className="xmas-speaker" jacket="#1d5fd1" />
      {message ? (
        <div aria-live="polite" className="xmas-bubble xmas-bubble--message">
          {message}
        </div>
      ) : (
        <p aria-hidden="true" className="xmas-bubble">
          {goal ? `MÅÅÅÅL! ${goal.result}` : joke}
        </p>
      )}
      <VarReindeer className="xmas-speaker xmas-speaker--late" />
      <p className="xmas-clock">
        {now ? formatKickoffTime(now, timeZone) : "--:--"}
      </p>
    </div>
  );
}

/** Null until the browser has taken over, so it never disagrees with the server. */
function useClock(): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const interval = setInterval(() => setNow(new Date()), CLOCK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  return now;
}

type HeroesProps = {
  kind: "live" | "next" | "finished";
  matches: ScoreboardMatch[];
  nameOf: NameOf;
  timeZone: string;
  scoringMatchId?: string;
};

function Heroes({
  kind,
  matches,
  nameOf,
  timeZone,
  scoringMatchId,
}: HeroesProps) {
  if (matches.length === 0) {
    return null;
  }

  const heroFits = matches.length > 2 ? 15 : matches.length > 1 ? 23 : 19;

  return (
    <section
      aria-label={
        { live: "Live nå", next: "Neste avspark", finished: "Siste kamp" }[kind]
      }
      className="xmas-heroes"
      data-count={Math.min(matches.length, 5)}
    >
      {matches.map((match) => {
        const winner = winningSide(match);
        const champion =
          winner && isFinal(match) ? nameOf(match[winner]) : null;
        const details = [
          formatVenueLabel(match.venueName),
          match.code?.trim() || groupTitle(shortMatchLabel(match)),
          kind === "next" || matches.length > 2
            ? null
            : formatKickoffTime(match.kickoffAt, timeZone),
          match.home.extraTime != null ? "Etter ekstraomganger" : null,
        ];
        return (
          <article
            key={match.id}
            aria-current={kind === "live" ? "true" : undefined}
            className="xmas-hero"
            data-scored={match.id === scoringMatchId ? "" : undefined}
          >
            <header>
              <HeroBadge match={match} timeZone={timeZone} />
              {champion ? (
                <span className="xmas-champion">Cupmester: {champion}!</span>
              ) : (
                <span>{details.filter(Boolean).join(" · ")}</span>
              )}
            </header>
            {(["home", "away"] as const).map((side) => (
              <p key={side} className="xmas-hero-team">
                <Fit text={nameOf(match[side])} fits={heroFits} />
                {match[side].penalties != null ? (
                  <span className="xmas-penalties">
                    {match[side].penalties} str.
                  </span>
                ) : null}
                {match.status === "scheduled" ? null : (
                  <span className="xmas-bauble">{totalGoals(match[side])}</span>
                )}
              </p>
            ))}
          </article>
        );
      })}
    </section>
  );
}

function isFinal(match: ScoreboardMatch): boolean {
  return /^finale/iu.test(match.code?.trim() ?? "");
}

function HeroBadge({
  match,
  timeZone,
}: {
  match: ScoreboardMatch;
  timeZone: string;
}) {
  switch (match.status) {
    case "in_progress":
      return <strong className="xmas-badge xmas-badge--live">Live</strong>;
    case "disputed":
      return <strong className="xmas-badge">Tvist</strong>;
    case "finalized":
      return <strong className="xmas-badge">Ferdig</strong>;
    default:
      return (
        <strong className="xmas-badge">
          Neste: {formatKickoffTime(match.kickoffAt, timeZone)}
        </strong>
      );
  }
}

type GroupTableProps = {
  title: string;
  standings: ScoreboardStanding[];
  entryNames: ReadonlyMap<string, string>;
  fits: number;
};

function GroupTable({ title, standings, entryNames, fits }: GroupTableProps) {
  return (
    <section className="xmas-patch">
      <table>
        <colgroup>
          <col className="xmas-col-place" />
          <col />
          <col span={3} className="xmas-col-number" />
        </colgroup>
        <thead>
          <tr>
            <th colSpan={2} scope="col">
              <h2>{title}</h2>
            </th>
            <th scope="col">K</th>
            <th scope="col">+/-</th>
            <th scope="col">P</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row, index) => (
            <tr key={row.entryId}>
              <td>
                <span className="xmas-place">{row.position ?? index + 1}</span>
              </td>
              <td>
                <Fit
                  text={entryNames.get(row.entryId) ?? "Ukjent"}
                  fits={fits}
                />
              </td>
              <td>{row.played}</td>
              <td>
                {row.goalDifference > 0
                  ? `+${row.goalDifference}`
                  : row.goalDifference}
              </td>
              <td>{row.points}</td>
            </tr>
          ))}
          {standings.length === 0 ? (
            <tr>
              <td colSpan={5}>Tabellen fylles når kampene er i gang</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </section>
  );
}

type MatchListProps = {
  title: string;
  matches: ScoreboardMatch[];
  nameOf: NameOf;
  timeZone: string;
  green?: boolean;
};

function MatchList({
  title,
  matches,
  nameOf,
  timeZone,
  green = false,
}: MatchListProps) {
  if (matches.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={title}
      className={`xmas-patch ${green ? "xmas-patch--green" : ""}`}
      style={{ "--items": matches.length } as CSSProperties}
    >
      <h2>{title}</h2>
      <ol className="xmas-matches">
        {matches.map((match) => {
          const winner = winningSide(match);
          const penalties = match.home.penalties != null;
          const fitsFor = (side: "home" | "away") =>
            (penalties ? 9 : 13) - (winner === side ? 1 : 0);
          return (
            <li key={match.id}>
              <time dateTime={match.kickoffAt.toISOString()}>
                {formatKickoffTime(match.kickoffAt, timeZone)}
              </time>
              <Fit
                className="xmas-venue"
                text={match.venueName ? formatVenueLabel(match.venueName) : "–"}
                fits={7}
              />
              <Fit
                className="xmas-tag"
                text={shortMatchLabel(match)}
                fits={5}
              />
              <Fit
                className={winner === "home" ? "xmas-won" : ""}
                text={nameOf(match.home)}
                fits={fitsFor("home")}
              />
              <Result match={match} />
              <Fit
                className={winner === "away" ? "xmas-won" : ""}
                text={nameOf(match.away)}
                fits={fitsFor("away")}
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Result({ match }: { match: ScoreboardMatch }) {
  if (match.status === "scheduled") {
    return <span className="xmas-result xmas-result--open">–</span>;
  }
  const { home, away } = match;
  return (
    <span className="xmas-result">
      {totalGoals(home)}–{totalGoals(away)}
      {home.penalties != null || away.penalties != null ? (
        <small>
          {home.penalties ?? 0}–{away.penalties ?? 0} str.
        </small>
      ) : null}
    </span>
  );
}

type ScorersProps = {
  scorers: ScoreboardTopScorer[];
  entryNames: ReadonlyMap<string, string>;
  /** In columns under the group tables, instead of one below the other. */
  wide?: boolean;
};

function Scorers({ scorers, entryNames, wide = false }: ScorersProps) {
  return (
    <section
      aria-label="Toppscorere"
      className={`xmas-patch ${wide ? "xmas-patch--wide" : ""}`}
      style={{ "--items": scorers.length } as CSSProperties}
    >
      <h2>Toppscorere</h2>
      <ol className="xmas-scorers">
        {scorers.map((scorer) => (
          <li key={`${scorer.entryId}-${scorer.personId}`}>
            <span className="xmas-place">
              {scorer.goals}
              <span className="sr-only"> mål</span>
            </span>
            <Fit text={scorer.name || "Ukjent"} fits={wide ? 15.5 : 26} />
            <Fit
              className="xmas-club"
              text={entryNames.get(scorer.entryId) ?? ""}
              fits={wide ? 16 : 19}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

type RoundsProps = {
  rounds: KnockoutRound[];
  nameOf: NameOf;
  timeZone: string;
};

function Rounds({ rounds, nameOf, timeZone }: RoundsProps) {
  return (
    <section aria-label="Sluttspill" className="xmas-rounds">
      {rounds.map((round) => (
        <div
          key={round.title}
          className="xmas-round"
          data-columns={round.columns}
        >
          <h2>{round.title}</h2>
          <ol>
            {round.matches.map((match) => {
              const winner = winningSide(match);
              return (
                <li
                  key={match.id}
                  className="xmas-tie"
                  data-live={isLiveMatch(match.status) ? "" : undefined}
                  data-final={isFinal(match) ? "" : undefined}
                >
                  <p>
                    <time dateTime={match.kickoffAt.toISOString()}>
                      {formatKickoffTime(match.kickoffAt, timeZone)}
                    </time>
                    <span>
                      {match.venueName ? formatVenueLabel(match.venueName) : ""}
                    </span>
                    <span>{match.code}</span>
                  </p>
                  {(["home", "away"] as const).map((side) => (
                    <p
                      key={side}
                      className={winner === side ? "xmas-won" : undefined}
                    >
                      <Fit
                        text={nameOf(match[side])}
                        fits={winner === side ? 14 : 16}
                      />
                      {match[side].penalties != null ? (
                        <small>({match[side].penalties})</small>
                      ) : null}
                      <b>
                        {match.status === "scheduled"
                          ? ""
                          : totalGoals(match[side])}
                      </b>
                    </p>
                  ))}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
