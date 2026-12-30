"use client";

import "./julemodus.css";

import { type CSSProperties, useEffect, useState } from "react";
import type { ScoreboardMatch } from "../scoreboard-ui-types";
import {
  BarnNisse,
  Football,
  Nisse,
  SleighAndVarBus,
  TackyTree,
  VarReindeer,
} from "./julemodus-figures";
import {
  JULEMODUS_HEADLINE,
  JULEMODUS_JOKE_INTERVAL_MS,
  JULEMODUS_ONE_LINERS,
} from "./julemodus-jokes";
import { useGoalCelebration } from "./use-goal-celebration";

export type JulemodusLayerProps = {
  matches: ScoreboardMatch[];
  entryNames: ReadonlyMap<string, string>;
};

const CONFETTI_COLORS = ["#ffcf3f", "#ff3b3b", "#39ff88", "#35e0ff", "#ff4fc3"];
const CONFETTI = Array.from({ length: 24 }, (_, index) => ({
  id: index,
  style: {
    left: `${(index * 41) % 100}%`,
    backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    "--xmas-delay": `${((index * 7) % 24) / 8}s`,
  } as CSSProperties,
}));

/**
 * All the decorations. They are drawn behind the content, whose panels are
 * opaque in this mode, so they can never cover a score or a table.
 */
export function JulemodusLayer({ matches, entryNames }: JulemodusLayerProps) {
  const goal = useGoalCelebration(matches, entryNames);
  const joke = useRotatingJoke();

  return (
    <div aria-hidden="true" className="xmas-layer">
      <div className="xmas-frame">
        {goal ? <div key={goal.key} className="xmas-glow" /> : null}
        <div className="xmas-wire" />
        <div className="xmas-lights xmas-blink-a" />
        <div className="xmas-lights xmas-lights--b xmas-blink-b" />
        <Nisse className="xmas-peek xmas-peek--left" jacket="#7a2bd1" />
        <BarnNisse className="xmas-peek xmas-peek--right" />
        {goal ? (
          <div key={`confetti-${goal.key}`}>
            {CONFETTI.map((piece) => (
              <i key={piece.id} className="xmas-confetti" style={piece.style} />
            ))}
          </div>
        ) : null}
      </div>

      <div className="xmas-top">
        <Nisse className="xmas-dancer" jacket="#1d5fd1" />
        <div className="xmas-sign">
          <p className="xmas-headline">
            {goal ? "MÅÅÅÅL!" : JULEMODUS_HEADLINE}
          </p>
          <p className="xmas-joke">{goal ? goal.result : joke}</p>
        </div>
        <BarnNisse className="xmas-dancer xmas-dancer--late" />
      </div>

      <div className="xmas-stage">
        <VarReindeer className="xmas-giant xmas-giant--reindeer" />
        <BarnNisse className="xmas-giant xmas-giant--nisse" />
        <div className="xmas-pitch">
          <Nisse className="xmas-player" jacket="#d3122e" hat="#12813f" />
          <div className="xmas-pass">
            <Football className="xmas-ball" />
          </div>
          <Nisse className="xmas-player xmas-player--right" />
        </div>
        <TackyTree className="xmas-tree" />
        <div className="xmas-walk">
          <BarnNisse className="xmas-walker" />
          <Nisse className="xmas-walker" jacket="#ff4fc3" hat="#7a2bd1" />
          <BarnNisse className="xmas-walker" />
        </div>
        <SleighAndVarBus className="xmas-sleigh" />
        {goal ? (
          <div key={goal.key} className="xmas-goal">
            <Nisse className="xmas-jumper" />
            <p className="xmas-goal-text">Mål for {goal.team}!</p>
            <Nisse
              className="xmas-jumper xmas-jumper--late"
              jacket="#d3122e"
              hat="#12813f"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function useRotatingJoke(): string {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(
      () => setIndex((current) => (current + 1) % JULEMODUS_ONE_LINERS.length),
      JULEMODUS_JOKE_INTERVAL_MS,
    );
    return () => clearInterval(interval);
  }, []);

  return JULEMODUS_ONE_LINERS[index] ?? JULEMODUS_ONE_LINERS[0];
}
