import type {
  ScoreboardGroupTable,
  ScoreboardMatch,
} from "../scoreboard-ui-types";
import { compareMatchesDefault, isLiveMatch } from "../scoreboard-utils";

// Rows shared by the two lists of matches. Nobody scrolls the big screen.
const LIST_ROWS = 12;
const MIN_RESULT_ROWS = 4;
const MAX_NEXT_HEROES = 4;
const ROUND_COLUMNS = 3;
const TIES_PER_COLUMN = 4;

export type KnockoutRound = {
  title: string;
  /** Columns on the big screen: a round with many matches gets two. */
  columns: number;
  matches: ScoreboardMatch[];
};

export type ScreenPlan = {
  /** Group tables, or the way to the final once every group is finished. */
  phase: "groups" | "knockout";
  /** What the big cards show: matches now, the next kickoff or the last result. */
  heroKind: "live" | "next" | "finished";
  heroes: ScoreboardMatch[];
  /** Empty in the knockout phase, where the rounds show the same matches. */
  upcoming: ScoreboardMatch[];
  results: ScoreboardMatch[];
  rounds: KnockoutRound[];
};

/** What the big screen shows at this point of the tournament. */
export function planScreen(
  matches: ScoreboardMatch[],
  tables: ScoreboardGroupTable[],
): ScreenPlan {
  const ordered = [...matches].sort(compareMatchesDefault);
  const live = ordered.filter((match) => isLiveMatch(match.status));
  const scheduled = ordered.filter((match) => match.status === "scheduled");
  const latest = ordered
    .filter((match) => match.status === "finalized")
    .sort((a, b) => b.kickoffAt.getTime() - a.kickoffAt.getTime());
  const knockout = ordered.filter((match) => !match.groupCode);

  const groupsAreDone = ordered.every(
    (match) => !match.groupCode || match.status === "finalized",
  );
  const phase =
    tables.length > 0 && knockout.length > 0 && groupsAreDone
      ? "knockout"
      : "groups";

  let heroKind: ScreenPlan["heroKind"] = "live";
  let heroes = live;
  if (heroes.length === 0) {
    const first = scheduled[0];
    heroKind = first ? "next" : "finished";
    heroes = first
      ? scheduled
          .filter(
            (match) => match.kickoffAt.getTime() === first.kickoffAt.getTime(),
          )
          .slice(0, MAX_NEXT_HEROES)
      : latest.slice(0, 1);
  }

  const shown = new Set(heroes);
  const waiting = scheduled.filter((match) => !shown.has(match));
  const played = latest.filter((match) => !shown.has(match));

  if (phase === "knockout") {
    return {
      phase,
      heroKind,
      heroes,
      upcoming: [],
      results: [],
      rounds: roundsAroundNow(groupIntoRounds(knockout)),
    };
  }

  const resultRows = Math.max(
    Math.min(played.length, MIN_RESULT_ROWS),
    LIST_ROWS - waiting.length,
  );
  return {
    phase,
    heroKind,
    heroes,
    upcoming: waiting.slice(0, LIST_ROWS - Math.min(resultRows, LIST_ROWS)),
    results: played.slice(0, resultRows),
    rounds: [],
  };
}

/**
 * Knockout matches by round, in the order they are played. Rounds with a single
 * match, such as the bronze final and the final, share the last column.
 */
export function groupIntoRounds(matches: ScoreboardMatch[]): KnockoutRound[] {
  const byTitle = new Map<string, ScoreboardMatch[]>();
  for (const match of matches) {
    const title = match.code?.trim().replace(/\s*\d+$/u, "") || "Sluttspill";
    byTitle.set(title, [...(byTitle.get(title) ?? []), match]);
  }

  const rounds: KnockoutRound[] = [];
  const finals: ScoreboardMatch[] = [];
  for (const [title, inRound] of byTitle) {
    if (inRound.length > 1) {
      rounds.push({
        title,
        matches: inRound,
        columns: inRound.length > TIES_PER_COLUMN ? 2 : 1,
      });
    } else {
      finals.push(...inRound);
    }
  }
  if (finals.length > 0) {
    rounds.push({ title: "Finale", matches: finals, columns: 1 });
  }
  return rounds;
}

/** The round being played and what comes after it, then earlier rounds if there is room. */
export function roundsAroundNow(rounds: KnockoutRound[]): KnockoutRound[] {
  const current = rounds.findIndex((round) =>
    round.matches.some((match) => match.status !== "finalized"),
  );
  const start = current === -1 ? rounds.length - 1 : current;
  const shown: KnockoutRound[] = [];
  let room = ROUND_COLUMNS;

  for (const round of rounds.slice(Math.max(start, 0))) {
    if (round.columns > room) {
      return shown;
    }
    shown.push(round);
    room -= round.columns;
  }
  for (const round of rounds.slice(0, Math.max(start, 0)).reverse()) {
    if (round.columns > room) {
      break;
    }
    shown.unshift(round);
    room -= round.columns;
  }
  return shown;
}

const ROUND_ABBREVIATIONS: [RegExp, string][] = [
  [/^åttedelsfinale/iu, "ÅF"],
  [/^kvartfinale/iu, "KF"],
  [/^semifinale/iu, "SF"],
  [/^bronse.*$/iu, "Bronse"],
];

/** "A" for a group match, "KF 2" for the second quarter-final. */
export function shortMatchLabel(
  match: Pick<ScoreboardMatch, "code" | "groupCode">,
): string {
  const group = match.groupCode?.trim().replace(/^gruppe\s+/iu, "");
  if (group) {
    return group;
  }
  const code = match.code?.trim() ?? "";
  for (const [pattern, short] of ROUND_ABBREVIATIONS) {
    if (pattern.test(code)) {
      return code.replace(pattern, short);
    }
  }
  return code;
}

export function totalGoals(side: ScoreboardMatch["home"]): number {
  return side.score + (side.extraTime ?? 0);
}

/** Null when the match is a draw or not finished. */
export function winningSide(match: ScoreboardMatch): "home" | "away" | null {
  if (match.status !== "finalized") {
    return null;
  }
  const difference =
    totalGoals(match.home) - totalGoals(match.away) ||
    (match.home.penalties ?? 0) - (match.away.penalties ?? 0);
  if (difference === 0) {
    return null;
  }
  return difference > 0 ? "home" : "away";
}
