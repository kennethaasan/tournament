"use client";

import { ArrowUpRight, Snowflake, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils/cn";

type PreviewTab = "matches" | "standings" | "screen";
type PreviewTheme = "nordic" | "christmas";

const SAMPLE_MATCHES = [
  {
    id: "m1",
    time: "18:00",
    venue: "Bane 1",
    group: "Gruppe A",
    home: "Trondheim Nord",
    away: "Ranheim BK",
    score: "2 - 1",
    status: "live" as const,
  },
  {
    id: "m2",
    time: "18:30",
    venue: "Bane 2",
    group: "Gruppe A",
    home: "Nidelv IL",
    away: "Byåsen FK",
    score: "1 - 1",
    status: "final" as const,
  },
  {
    id: "m3",
    time: "19:00",
    venue: "Bane 1",
    group: "Gruppe B",
    home: "Vanvikan IL",
    away: "Strindheim",
    score: "19:00",
    status: "scheduled" as const,
  },
];

const SAMPLE_STANDINGS = [
  { pos: 1, team: "Trondheim Nord", p: 3, w: 3, d: 0, l: 0, gd: "+6", pts: 9 },
  { pos: 2, team: "Ranheim BK", p: 3, w: 2, d: 0, l: 1, gd: "+3", pts: 6 },
  { pos: 3, team: "Nidelv IL", p: 3, w: 0, d: 1, l: 2, gd: "-4", pts: 1 },
  { pos: 4, team: "Byåsen FK", p: 3, w: 0, d: 1, l: 2, gd: "-5", pts: 1 },
];

export function LandingScoreboardPreview() {
  const [tab, setTab] = useState<PreviewTab>("matches");
  const [theme, setTheme] = useState<PreviewTheme>("nordic");

  const isChristmas = theme === "christmas";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border shadow-2xl transition-[background,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        isChristmas
          ? "border-amber-200/25 bg-[linear-gradient(150deg,#3d0b0b_0%,#7a1616_50%,#143324_100%)] text-white"
          : "border-white/15 bg-[#0f1d3a] text-white",
      )}
    >
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          {isChristmas ? (
            <Snowflake className="h-4 w-4 text-amber-200" aria-hidden="true" />
          ) : (
            <Trophy className="h-4 w-4 text-blue-300" aria-hidden="true" />
          )}
          <span className="font-display text-sm font-semibold tracking-tight sm:text-base">
            {isChristmas ? "Vanvikan Julecup 2025" : "Trondheim Cup 2025"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View tabs */}
          <div
            role="tablist"
            aria-label="Forhåndsvisningsmodus"
            className="inline-flex rounded-lg border border-white/15 bg-black/25 p-0.5 text-sm"
          >
            {(
              [
                { id: "matches", label: "Kamper" },
                { id: "standings", label: "Tabell" },
                { id: "screen", label: "Storskjerm" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                  tab === item.id
                    ? "bg-white text-slate-950"
                    : "text-white/80 hover:text-white",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Competition theme switcher */}
          <fieldset
            aria-label="Turneringstema"
            className="inline-flex rounded-lg border border-white/15 bg-black/25 p-0.5 text-sm"
          >
            <button
              type="button"
              aria-pressed={!isChristmas}
              onClick={() => setTheme("nordic")}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                !isChristmas
                  ? "bg-blue-400 text-slate-950"
                  : "text-white/80 hover:text-white",
              )}
            >
              Standard
            </button>
            <button
              type="button"
              aria-pressed={isChristmas}
              onClick={() => setTheme("christmas")}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                isChristmas
                  ? "bg-amber-300 text-slate-950"
                  : "text-white/80 hover:text-white",
              )}
            >
              Juletema
            </button>
          </fieldset>
        </div>
      </div>

      {/* Stage content */}
      <div className="p-4 sm:p-6">
        {tab === "matches" ? (
          <div className="divide-y divide-white/10">
            {SAMPLE_MATCHES.map((match) => (
              <div
                key={match.id}
                className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-6"
              >
                <div className="flex items-center justify-between gap-2 text-sm text-white/75 tabular-nums sm:block">
                  <div>
                    <span className="font-semibold text-white">
                      {match.time}
                    </span>
                    <span className="sm:hidden">
                      {" "}
                      · {match.venue} · {match.group}
                    </span>
                  </div>
                  <div className="hidden sm:block">{match.venue}</div>
                  <div className="sm:hidden">
                    {match.status === "live" ? (
                      <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                        Pågår
                      </span>
                    ) : match.status === "final" ? (
                      <span className="text-xs font-medium text-emerald-300">
                        Slutt
                      </span>
                    ) : (
                      <span className="text-xs text-white/75">Planlagt</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:block sm:min-w-0 sm:text-start">
                  <div className="min-w-0 text-base font-semibold text-white">
                    {match.home}{" "}
                    <span className="font-normal text-white/65">mot</span>{" "}
                    {match.away}
                  </div>
                  <div className="hidden text-sm text-white/75 sm:block">
                    {match.group}
                  </div>
                  <span className="shrink-0 font-display text-lg font-bold tabular-nums text-white sm:hidden">
                    {match.score}
                  </span>
                </div>

                <div className="hidden items-center gap-3 tabular-nums sm:flex">
                  {match.status === "live" ? (
                    <span className="rounded-md bg-red-600 px-2 py-0.5 text-sm font-semibold text-white">
                      Pågår
                    </span>
                  ) : match.status === "final" ? (
                    <span className="text-sm font-medium text-emerald-300">
                      Slutt
                    </span>
                  ) : (
                    <span className="text-sm text-white/75">Planlagt</span>
                  )}
                  <span className="min-w-[3.25rem] text-end font-display text-lg font-bold text-white">
                    {match.score}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : tab === "standings" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm tabular-nums">
              <thead>
                <tr className="border-b border-white/15 text-white/75">
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-4 font-medium">Lag</th>
                  <th className="py-2 px-2 text-end font-medium">K</th>
                  <th className="py-2 px-2 text-end font-medium">V</th>
                  <th className="py-2 px-2 text-end font-medium">U</th>
                  <th className="py-2 px-2 text-end font-medium">T</th>
                  <th className="py-2 px-2 text-end font-medium">MF</th>
                  <th className="py-2 pl-2 text-end font-semibold text-white">
                    P
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {SAMPLE_STANDINGS.map((row) => (
                  <tr key={row.team}>
                    <td className="py-2.5 pr-3 font-semibold text-white/80">
                      {row.pos}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-white">
                      {row.team}
                    </td>
                    <td className="py-2.5 px-2 text-end text-white/80">
                      {row.p}
                    </td>
                    <td className="py-2.5 px-2 text-end text-white/80">
                      {row.w}
                    </td>
                    <td className="py-2.5 px-2 text-end text-white/80">
                      {row.d}
                    </td>
                    <td className="py-2.5 px-2 text-end text-white/80">
                      {row.l}
                    </td>
                    <td className="py-2.5 px-2 text-end text-white/80">
                      {row.gd}
                    </td>
                    <td className="py-2.5 pl-2 text-end font-bold text-white">
                      {row.pts}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[1.35fr_1fr]">
            <div className="rounded-xl border border-white/15 bg-black/25 p-4 text-start">
              <div className="flex items-center justify-between text-sm text-white/75">
                <span>Bane 1 · Gruppe A</span>
                <span className="font-semibold text-red-300">Spilles nå</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <span className="font-display text-xl font-bold">
                  Trondheim Nord
                </span>
                <span className="font-display text-3xl font-bold tabular-nums">
                  2 - 1
                </span>
                <span className="font-display text-xl font-bold text-end">
                  Ranheim BK
                </span>
              </div>
              <p className="mt-3 text-sm text-white/80">
                Høydepunkt: Mats Berg scorer 2-1 etter 14 minutter.
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/20 p-4 text-start">
              <div className="text-sm font-semibold text-white">
                Toppscorere
              </div>
              <ol className="mt-2.5 space-y-2 text-sm tabular-nums">
                <li className="flex justify-between">
                  <span>1. Mats Berg</span>
                  <span className="font-semibold">4 mål</span>
                </li>
                <li className="flex justify-between text-white/85">
                  <span>2. Jonas Bakke</span>
                  <span className="font-semibold">3 mål</span>
                </li>
                <li className="flex justify-between text-white/80">
                  <span>3. Emil Solberg</span>
                  <span className="font-semibold">2 mål</span>
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>

      {/* Footer link to live demo */}
      <div className="flex flex-col items-start justify-between gap-2 border-t border-white/15 bg-black/20 px-4 py-3 text-sm text-white/80 sm:flex-row sm:items-center sm:px-6">
        <span>Hver konkurranse velger egne farger og sesongtema.</span>
        <Link
          href="/competitions/trondheim-cup/2025/scoreboard"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-white underline-offset-4 hover:underline"
        >
          <span>Åpne live demo</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
