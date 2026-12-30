"use client";

import dynamic from "next/dynamic";
import { Component, createContext, type ReactNode, useContext } from "react";
import type { JulemodusPublicProps } from "./julemodus-public";
import type { JulemodusScreenProps } from "./julemodus-screen";

// What to show while a chunk is on its way.
const Waiting = createContext<ReactNode>(null);

function ShowWaiting() {
  return useContext(Waiting);
}

// Figures, fonts and stylesheets live in their own chunks, fetched only when
// the "Jul" theme is showing.
const Public = dynamic(
  () => import("./julemodus-public").then((module) => module.JulemodusPublic),
  { ssr: false, loading: ShowWaiting },
);
const Screen = dynamic(
  () => import("./julemodus-screen").then((module) => module.JulemodusScreen),
  { ssr: false, loading: ShowWaiting },
);

/**
 * The scores matter more than the fun: if julemodus crashes, or its chunk cannot
 * be fetched, the plain scoreboard carries on without it.
 */
class PlainOnFailure extends Component<
  { children: ReactNode; plain: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.plain : this.props.children;
  }
}

/** The public view in its Christmas jumper. */
export function JulemodusPublicView({
  children,
  ...props
}: JulemodusPublicProps) {
  return (
    <PlainOnFailure plain={children}>
      <Waiting value={children}>
        <Public {...props}>{children}</Public>
      </Waiting>
    </PlainOnFailure>
  );
}

/** The whole big screen, with the plain one to fall back on. */
export function JulemodusBigScreen({
  plain,
  ...props
}: JulemodusScreenProps & { plain: ReactNode }) {
  return (
    <PlainOnFailure plain={plain}>
      <Waiting value={plain}>
        <Screen {...props} />
      </Waiting>
    </PlainOnFailure>
  );
}
