"use client";

import "./julemodus.css";

import type { ReactNode } from "react";
import type { ScoreboardMatch } from "../scoreboard-ui-types";
import { Confetti, Ground, Lights } from "./julemodus-decorations";
import { BarnNisse, Nisse } from "./julemodus-figures";
import { JULEMODUS_FONT_CLASS } from "./julemodus-fonts";
import { JULEMODUS_HEADLINE, useRotatingJoke } from "./julemodus-jokes";
import { JULEMODUS_KNIT_STYLE } from "./julemodus-knit";
import { useGoalCelebration } from "./use-goal-celebration";

export type JulemodusPublicProps = {
  matches: ScoreboardMatch[];
  entryNames: ReadonlyMap<string, string>;
  children: ReactNode;
};

/**
 * The normal public view, dressed up. The decorations are drawn behind the
 * content, whose patches are opaque, so they can never cover a score.
 */
export function JulemodusPublic({
  matches,
  entryNames,
  children,
}: JulemodusPublicProps) {
  const goal = useGoalCelebration(matches, entryNames);
  const joke = useRotatingJoke();

  return (
    <div
      className={`xmas-public ${JULEMODUS_FONT_CLASS}`}
      style={JULEMODUS_KNIT_STYLE}
    >
      <div aria-hidden="true" className="xmas-layer">
        <div className="xmas-snow" />
        {goal ? <Confetti key={goal.key} /> : null}
        <div className="xmas-top">
          <Nisse className="xmas-dancer" jacket="#1d5fd1" />
          <div className="xmas-sign">
            <p className="xmas-headline">
              {goal ? "MÅÅÅÅL!" : JULEMODUS_HEADLINE}
            </p>
            {goal || joke !== JULEMODUS_HEADLINE ? (
              <p className="xmas-joke">{goal ? goal.result : joke}</p>
            ) : null}
          </div>
          <BarnNisse className="xmas-dancer xmas-dancer--late" />
        </div>
        <Lights />
        <Ground goal={goal} />
      </div>
      <div className="xmas-content">{children}</div>
    </div>
  );
}
