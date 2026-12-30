"use client";

import { useEffect, useRef, useState } from "react";
import type { ScoreboardMatch } from "../scoreboard-ui-types";

export const GOAL_CELEBRATION_MS = 10_000;
const MAX_WAITING_GOALS = 3;

export type CelebratedGoal = {
  key: string;
  matchId: string;
  team: string;
  result: string;
};

type GoalCount = { home: number; away: number };

function goalsBySide(match: ScoreboardMatch): GoalCount {
  return {
    home: match.home.score + (match.home.extraTime ?? 0),
    away: match.away.score + (match.away.extraTime ?? 0),
  };
}

export function countGoals(matches: ScoreboardMatch[]): Map<string, GoalCount> {
  return new Map(matches.map((match) => [match.id, goalsBySide(match)]));
}

/**
 * Goals since the previous poll, in matches being played now. Results that are
 * typed in or corrected after the final whistle are not celebrated, and neither
 * are matches we see for the first time.
 */
export function detectGoals(
  previous: ReadonlyMap<string, GoalCount>,
  matches: ScoreboardMatch[],
  entryNames: ReadonlyMap<string, string>,
): CelebratedGoal[] {
  const goals: CelebratedGoal[] = [];

  for (const match of matches) {
    const before = previous.get(match.id);
    if (!before || match.status !== "in_progress") {
      continue;
    }

    const now = goalsBySide(match);
    const nameOf = (side: ScoreboardMatch["home"]) =>
      entryNames.get(side.entryId ?? "") ?? side.name;
    const result = `${nameOf(match.home)} ${now.home} – ${now.away} ${nameOf(match.away)}`;

    for (const side of ["home", "away"] as const) {
      if (now[side] > before[side]) {
        goals.push({
          key: `${match.id}-${side}-${now.home}-${now.away}`,
          matchId: match.id,
          team: nameOf(match[side]),
          result,
        });
      }
    }
  }

  return goals;
}

/** The goal to celebrate right now. Simultaneous goals take turns. */
export function useGoalCelebration(
  matches: ScoreboardMatch[],
  entryNames: ReadonlyMap<string, string>,
): CelebratedGoal | null {
  const previousRef = useRef<Map<string, GoalCount> | null>(null);
  const [queue, setQueue] = useState<CelebratedGoal[]>([]);

  useEffect(() => {
    const goals = previousRef.current
      ? detectGoals(previousRef.current, matches, entryNames)
      : [];
    previousRef.current = countGoals(matches);

    if (goals.length > 0) {
      const scoredAgain = new Set(goals.map((goal) => goal.matchId));
      setQueue(([current, ...waiting]) => {
        // A waiting goal from the same match now has an outdated result.
        const next = [
          ...waiting.filter((goal) => !scoredAgain.has(goal.matchId)),
          ...goals,
        ].slice(-MAX_WAITING_GOALS);
        return current ? [current, ...next] : next;
      });
    }
  }, [matches, entryNames]);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (!current) {
      return;
    }
    const timer = setTimeout(
      () => setQueue((goals) => goals.slice(1)),
      GOAL_CELEBRATION_MS,
    );
    return () => clearTimeout(timer);
  }, [current]);

  return current;
}
