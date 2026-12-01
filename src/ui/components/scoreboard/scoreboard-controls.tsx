"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  ConnectionStatus,
  ScoreboardMode,
  SeasonTheme,
  ThemeSource,
} from "./scoreboard-ui-types";

type ModeToggleProps = {
  mode: ScoreboardMode;
  onChange: (mode: ScoreboardMode) => void;
};

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div
      className="inline-flex h-10 items-center gap-1 rounded-xl border border-white/20 bg-black/25 p-1 text-xs font-semibold backdrop-blur-sm"
      role="tablist"
      aria-label="Velg visningsmodus"
    >
      <button
        type="button"
        role="tab"
        onClick={() => onChange("landing")}
        aria-selected={mode === "landing"}
        aria-controls="landing-panel"
        tabIndex={mode === "landing" ? 0 : -1}
        className={`inline-flex h-8 items-center rounded-lg px-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
          mode === "landing"
            ? "bg-white text-slate-950 shadow-sm"
            : "text-white/80 hover:bg-white/10 hover:text-white"
        }`}
      >
        Publikumsvisning
      </button>
      <button
        type="button"
        role="tab"
        onClick={() => onChange("screen")}
        aria-selected={mode === "screen"}
        aria-controls="screen-panel"
        tabIndex={mode === "screen" ? 0 : -1}
        className={`inline-flex h-8 items-center rounded-lg px-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
          mode === "screen"
            ? "bg-white text-slate-950 shadow-sm"
            : "text-white/80 hover:bg-white/10 hover:text-white"
        }`}
      >
        Storskjerm
      </button>
    </div>
  );
}

type ThemeControlsProps = {
  source: ThemeSource;
  onSourceChange: (value: ThemeSource) => void;
  season: SeasonTheme;
  onSeasonChange: (value: SeasonTheme) => void;
  showSeason: boolean;
};

export function ThemeControls({
  source,
  onSourceChange,
  season,
  onSeasonChange,
  showSeason,
}: ThemeControlsProps) {
  return (
    <div className="inline-flex min-h-10 flex-wrap items-center gap-2 rounded-xl border border-white/20 bg-black/25 p-1 pl-3 text-xs font-semibold backdrop-blur-sm">
      <ThemeSourceSelect value={source} onChange={onSourceChange} />
      {showSeason ? (
        <>
          <span
            className="hidden h-4 w-px bg-white/15 sm:inline-block"
            aria-hidden="true"
          />
          <SeasonSelect value={season} onChange={onSeasonChange} />
        </>
      ) : null}
    </div>
  );
}

type ThemeSourceSelectProps = {
  value: ThemeSource;
  onChange: (value: ThemeSource) => void;
};

function ThemeSourceSelect({ value, onChange }: ThemeSourceSelectProps) {
  return (
    <label className="inline-flex items-center gap-2">
      <span className="text-xs font-medium text-white/80">Tema</span>
      <span className="relative inline-flex items-center">
        <select
          aria-label="Velg temakilde"
          value={value}
          onChange={(event) => onChange(event.target.value as ThemeSource)}
          className="h-8 appearance-none rounded-lg border border-white/15 bg-white/10 pl-2.5 pr-7 text-xs font-semibold text-white outline-none transition-colors duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <option value="season" className="bg-slate-900 text-white">
            Sesong
          </option>
          <option value="competition" className="bg-slate-900 text-white">
            Konkurranse
          </option>
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-white/75"
          aria-hidden="true"
        />
      </span>
    </label>
  );
}

type SeasonSelectProps = {
  value: SeasonTheme;
  onChange: (value: SeasonTheme) => void;
};

function SeasonSelect({ value, onChange }: SeasonSelectProps) {
  const options: Array<{ value: SeasonTheme; label: string }> = [
    { value: "auto", label: "Standard" },
    { value: "christmas", label: "Jul" },
    { value: "winter", label: "Vinter" },
    { value: "spring", label: "Vår" },
    { value: "summer", label: "Sommer" },
    { value: "fall", label: "Høst" },
  ];

  return (
    <label className="inline-flex items-center gap-2">
      <span className="text-xs font-medium text-white/80">Sesong</span>
      <span className="relative inline-flex items-center">
        <select
          aria-label="Velg sesongtema"
          value={value}
          onChange={(event) => onChange(event.target.value as SeasonTheme)}
          className="h-8 appearance-none rounded-lg border border-white/15 bg-white/10 pl-2.5 pr-7 text-xs font-semibold text-white outline-none transition-colors duration-150 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              className="bg-slate-900 text-white"
            >
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-white/75"
          aria-hidden="true"
        />
      </span>
    </label>
  );
}

type ConnectionStatusIndicatorProps = {
  status: ConnectionStatus;
  lastUpdated: Date | null;
  timeZone?: string;
};

export function ConnectionStatusIndicator({
  status,
  lastUpdated,
  timeZone = "Europe/Oslo",
}: ConnectionStatusIndicatorProps) {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const statusConfig = {
    connected: { color: "bg-emerald-400", label: "Tilkoblet" },
    connecting: {
      color: "bg-amber-400 animate-pulse motion-reduce:animate-none",
      label: "Kobler til...",
    },
    disconnected: { color: "bg-red-400", label: "Frakoblet" },
  };

  const config = statusConfig[status];

  return (
    <div className="flex items-center gap-2 text-sm text-white/85 tabular-nums">
      <span
        className={`h-2 w-2 rounded-full ${config.color}`}
        aria-hidden="true"
      />
      <span className="sr-only">{config.label}</span>
      {hasMounted && lastUpdated ? (
        <span>
          Sist oppdatert{" "}
          <time dateTime={lastUpdated.toISOString()} suppressHydrationWarning>
            {new Intl.DateTimeFormat("nb-NO", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              timeZone,
            }).format(lastUpdated)}
          </time>
        </span>
      ) : null}
    </div>
  );
}
