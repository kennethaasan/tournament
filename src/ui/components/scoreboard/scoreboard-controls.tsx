"use client";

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
      className="flex min-h-10 items-center gap-1 rounded-lg border border-white/25 bg-white/10 p-1 text-xs font-semibold"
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
        className={`rounded-md px-3 py-1.5 transition focus:outline-none focus:ring-2 focus:ring-white/50 ${
          mode === "landing"
            ? "bg-white text-slate-900"
            : "text-white/80 hover:text-white"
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
        className={`rounded-md px-3 py-1.5 transition focus:outline-none focus:ring-2 focus:ring-white/50 ${
          mode === "screen"
            ? "bg-white text-slate-900"
            : "text-white/80 hover:text-white"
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
    <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold">
      <ThemeSourceSelect value={source} onChange={onSourceChange} />
      {showSeason ? (
        <SeasonSelect value={season} onChange={onSeasonChange} />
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
    <label className="flex items-center gap-1.5">
      <span className="text-xs font-medium text-white/85">Tema</span>
      <select
        aria-label="Velg temakilde"
        value={value}
        onChange={(event) => onChange(event.target.value as ThemeSource)}
        className="h-7 rounded-md border border-white/25 bg-black/25 px-2 text-xs font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <option value="season" className="bg-slate-900 text-white">
          Sesong
        </option>
        <option value="competition" className="bg-slate-900 text-white">
          Konkurranse
        </option>
      </select>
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
    <label className="flex items-center gap-1.5">
      <span className="text-xs font-medium text-white/85">Sesong</span>
      <select
        aria-label="Velg sesongtema"
        value={value}
        onChange={(event) => onChange(event.target.value as SeasonTheme)}
        className="h-7 rounded-md border border-white/25 bg-black/25 px-2 text-xs font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60"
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
