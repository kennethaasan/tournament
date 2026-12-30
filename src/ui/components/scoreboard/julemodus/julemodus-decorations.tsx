import type { CSSProperties } from "react";
import {
  BarnNisse,
  Football,
  Nisse,
  SleighAndVarBus,
  TackyTree,
} from "./julemodus-figures";
import type { CelebratedGoal } from "./use-goal-celebration";

const CONFETTI_COLORS = ["#ffcf3f", "#fff6e6", "#e0142f", "#12813f"];

const CONFETTI = Array.from({ length: 24 }, (_, index) => ({
  id: index,
  style: {
    left: `${(index * 41) % 100}%`,
    backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    "--xmas-delay": `${((index * 7) % 24) / 8}s`,
  } as CSSProperties,
}));

export function Lights() {
  return (
    <div aria-hidden="true" className="xmas-frame xmas-frame--lights">
      <div className="xmas-wire" />
      <div className="xmas-lights xmas-blink-a" />
      <div className="xmas-lights xmas-lights--b xmas-blink-b" />
    </div>
  );
}

export function Confetti() {
  return (
    <div aria-hidden="true" className="xmas-frame xmas-frame--confetti">
      {CONFETTI.map((piece) => (
        <i key={piece.id} className="xmas-confetti" style={piece.style} />
      ))}
    </div>
  );
}

export function Ground({ goal }: { goal: CelebratedGoal | null }) {
  return (
    <div aria-hidden="true" className="xmas-ground">
      <div className="xmas-pitch">
        <Nisse className="xmas-player" jacket="#d3122e" hat="#12813f" />
        <div className="xmas-pass">
          <Football className="xmas-ball" />
        </div>
        <Nisse className="xmas-player xmas-player--right" />
      </div>
      <BarnNisse className="xmas-farmer" />
      <BarnNisse className="xmas-farmer xmas-farmer--late" />
      <TackyTree className="xmas-tree" />
      <SleighAndVarBus className="xmas-sleigh" />
      <div className="xmas-snowdrift" />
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
  );
}
