"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import type { HarryLayerProps } from "./harry-layer";

export const HARRY_PARAM = "harry";

const HARRY_ON_VALUES = new Set(["1", "true", "ja"]);

/** Harry mode is off unless `?harry=` is one of the values above. */
export function parseHarryMode(value: string | null | undefined): boolean {
  return HARRY_ON_VALUES.has(value?.trim().toLowerCase() ?? "");
}

// Figures and stylesheet live in their own chunk, fetched only when the mode
// is on.
const HarryLayer = dynamic(
  () => import("./harry-layer").then((module) => module.HarryLayer),
  { ssr: false },
);

/**
 * The scoreboard matters more than the decorations: if they crash, or their
 * chunk cannot be fetched, the plain scoreboard carries on without them.
 */
class HarryBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function HarryMode(props: HarryLayerProps) {
  return (
    <HarryBoundary>
      <HarryLayer {...props} />
    </HarryBoundary>
  );
}
