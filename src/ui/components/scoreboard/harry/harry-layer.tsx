"use client";

import "./harry.css";

import { type CSSProperties, useEffect, useState } from "react";
import type { ScoreboardMatch } from "../scoreboard-ui-types";
import {
  Football,
  LoweredEstate,
  Nisse,
  TackyTree,
  VarReindeer,
} from "./harry-figures";
import {
  HARRY_HEADLINE,
  HARRY_JOKE_INTERVAL_MS,
  HARRY_ONE_LINERS,
} from "./harry-jokes";
import { useGoalCelebration } from "./use-goal-celebration";

export type HarryLayerProps = {
  matches: ScoreboardMatch[];
  entryNames: ReadonlyMap<string, string>;
};

const CONFETTI_COLORS = ["#ffcf3f", "#ff3b3b", "#39ff88", "#35e0ff", "#ff4fc3"];
const CONFETTI = Array.from({ length: 24 }, (_, index) => ({
  id: index,
  style: {
    left: `${(index * 41) % 100}%`,
    backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    "--harry-delay": `${((index * 7) % 24) / 8}s`,
  } as CSSProperties,
}));

/**
 * All the decorations. They are drawn behind the content, whose panels are
 * opaque in this mode, so they can never cover a score or a table.
 */
export function HarryLayer({ matches, entryNames }: HarryLayerProps) {
  const goal = useGoalCelebration(matches, entryNames);
  const joke = useRotatingJoke();

  return (
    <div aria-hidden="true" className="harry-layer">
      <div className="harry-frame">
        {goal ? <div key={goal.key} className="harry-glow" /> : null}
        <div className="harry-wire" />
        <div className="harry-lights harry-blink-a" />
        <div className="harry-lights harry-lights--b harry-blink-b" />
        <Nisse className="harry-peek harry-peek--left" jacket="#7a2bd1" />
        <Nisse className="harry-peek harry-peek--right" hat="#12813f" />
        {goal ? (
          <div key={`confetti-${goal.key}`}>
            {CONFETTI.map((piece) => (
              <i
                key={piece.id}
                className="harry-confetti"
                style={piece.style}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="harry-top">
        <Nisse className="harry-dancer" jacket="#1d5fd1" />
        <div className="harry-sign">
          <p className="harry-headline">{goal ? "MÅÅÅÅL!" : HARRY_HEADLINE}</p>
          <p className="harry-joke">{goal ? goal.result : joke}</p>
        </div>
        <Nisse className="harry-dancer harry-dancer--late" hat="#12813f" />
      </div>

      <div className="harry-stage">
        <VarReindeer className="harry-giant harry-giant--reindeer" />
        <Nisse
          className="harry-giant harry-giant--nisse"
          jacket="#ff4fc3"
          hat="#7a2bd1"
        />
        <div className="harry-pitch">
          <Nisse className="harry-player" jacket="#d3122e" hat="#12813f" />
          <div className="harry-pass">
            <Football className="harry-ball" />
          </div>
          <Nisse className="harry-player harry-player--right" />
        </div>
        <TackyTree className="harry-tree" />
        <div className="harry-walk">
          <Nisse className="harry-walker" jacket="#7a2bd1" />
        </div>
        <LoweredEstate className="harry-car" />
        {goal ? (
          <div key={goal.key} className="harry-goal">
            <Nisse className="harry-jumper" />
            <p className="harry-goal-text">Mål for {goal.team}!</p>
            <Nisse
              className="harry-jumper harry-jumper--late"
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
      () => setIndex((current) => (current + 1) % HARRY_ONE_LINERS.length),
      HARRY_JOKE_INTERVAL_MS,
    );
    return () => clearInterval(interval);
  }, []);

  return HARRY_ONE_LINERS[index] ?? HARRY_ONE_LINERS[0];
}
