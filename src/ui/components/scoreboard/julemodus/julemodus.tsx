"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import type { JulemodusLayerProps } from "./julemodus-layer";

// Figures and stylesheet live in their own chunk, fetched only when the
// "Jul" theme is showing.
const JulemodusLayer = dynamic(
  () => import("./julemodus-layer").then((module) => module.JulemodusLayer),
  { ssr: false },
);

/**
 * The scoreboard matters more than the decorations: if they crash, or their
 * chunk cannot be fetched, the plain scoreboard carries on without them.
 */
class DecorationsBoundary extends Component<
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

export function Julemodus(props: JulemodusLayerProps) {
  return (
    <DecorationsBoundary>
      <JulemodusLayer {...props} />
    </DecorationsBoundary>
  );
}
