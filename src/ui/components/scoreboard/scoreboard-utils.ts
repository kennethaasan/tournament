import type {
  ScoreboardData,
  ScoreboardMatch,
  SeasonTheme,
  ThemeSource,
} from "./scoreboard-ui-types";
import {
  SCREEN_BANNER_ROW_COST,
  SCREEN_DENSE_TABLE_HEAD_HEIGHT_EM,
  SCREEN_LIVE_CARD_ROW_COST,
  SCREEN_LIVE_CARDS_PER_ROW,
  SCREEN_MATCH_ROWS,
  SCREEN_MIN_RESULT_ROWS,
  SCREEN_SECOND_TABLE_ROW_COST,
  SCREEN_TABLE_HEAD_HEIGHT_EM,
  SCREEN_TABLE_ROW_HEIGHT_EM,
} from "./scoreboard-ui-types";

export function isLiveMatch(status: ScoreboardMatch["status"]): boolean {
  return status === "in_progress" || status === "disputed";
}

export function statusLabel(status: ScoreboardMatch["status"]): string {
  switch (status) {
    case "in_progress":
      return "Live";
    case "disputed":
      return "Tvist";
    case "finalized":
      return "Ferdig";
    default:
      return "Planlagt";
  }
}

export function formatMatchScore(match: ScoreboardMatch): string {
  const homeExtraTime = match.home.extraTime ?? 0;
  const awayExtraTime = match.away.extraTime ?? 0;
  const homePenalties = match.home.penalties ?? 0;
  const awayPenalties = match.away.penalties ?? 0;
  const hasPenalties =
    match.home.penalties != null || match.away.penalties != null;
  const hasExtraTime =
    match.home.extraTime != null || match.away.extraTime != null;

  const homeTotal = match.home.score + homeExtraTime;
  const awayTotal = match.away.score + awayExtraTime;

  if (
    match.status === "scheduled" &&
    match.home.score === 0 &&
    match.away.score === 0 &&
    homeExtraTime === 0 &&
    awayExtraTime === 0 &&
    homePenalties === 0 &&
    awayPenalties === 0
  ) {
    return "";
  }

  const markers: string[] = [];
  if (hasExtraTime) {
    markers.push("EEO");
  } else if (hasPenalties) {
    markers.push("ESP");
  }

  const markerLabel = markers.length > 0 ? ` (${markers.join(", ")})` : "";
  const penaltyLabel = hasPenalties
    ? ` ${homePenalties}–${awayPenalties} str.`
    : "";

  return `${homeTotal} – ${awayTotal}${markerLabel}${penaltyLabel}`;
}

export function formatDateOnly(date: Date, timeZone = "Europe/Oslo"): string {
  return new Intl.DateTimeFormat("nb-NO", {
    dateStyle: "medium",
    timeZone,
  }).format(date);
}

export function formatKickoff(date: Date, timeZone = "Europe/Oslo"): string {
  return new Intl.DateTimeFormat("nb-NO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function formatKickoffTime(
  date: Date,
  timeZone = "Europe/Oslo",
): string {
  return new Intl.DateTimeFormat("nb-NO", {
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function formatTimestamp(date: Date, timeZone = "Europe/Oslo"): string {
  return new Intl.DateTimeFormat("nb-NO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone,
  }).format(date);
}

/**
 * Label a venue so it can stand on its own, without an "Arena" column header.
 * Venues named with just a number ("1") become "Bane 1"; other names are kept.
 */
export function formatVenueLabel(venueName?: string | null): string {
  const name = venueName?.trim() ?? "";
  if (!name) {
    return "Bane ikke satt";
  }
  return /^\d+$/u.test(name) ? `Bane ${name}` : name;
}

/**
 * Label which match this is: the match code ("Kvartfinale 2") when set,
 * otherwise the group ("Gruppe A"). Returns null when neither is known.
 */
export function formatMatchLabel(
  match: Pick<ScoreboardMatch, "code" | "groupCode">,
): string | null {
  const code = match.code?.trim();
  if (code) {
    return code;
  }
  const groupCode = match.groupCode?.trim();
  if (!groupCode) {
    return null;
  }
  return /^gruppe\s/iu.test(groupCode) ? groupCode : `Gruppe ${groupCode}`;
}

/**
 * Compare venue names for sorting, extracting numeric suffixes.
 * E.g., "Bane 1" < "Bane 2" < "Bane 10"
 */
function compareVenues(a: string | null, b: string | null): number {
  const venueA = a ?? "";
  const venueB = b ?? "";

  // Extract the numeric suffix if present
  const numMatchA = venueA.match(/(\d+)\s*$/);
  const numMatchB = venueB.match(/(\d+)\s*$/);

  if (numMatchA && numMatchB) {
    const prefixA = venueA.slice(0, numMatchA.index).trim();
    const prefixB = venueB.slice(0, numMatchB.index).trim();

    // If prefixes are the same, compare numerically
    if (prefixA === prefixB) {
      return (
        Number.parseInt(numMatchA[1] ?? "0", 10) -
        Number.parseInt(numMatchB[1] ?? "0", 10)
      );
    }
  }

  return venueA.localeCompare(venueB);
}

/**
 * Default match sorting: time -> venue (numerically) -> group code
 */
export function compareMatchesDefault(
  a: ScoreboardMatch,
  b: ScoreboardMatch,
): number {
  // Primary: kickoff time
  const timeDiff = a.kickoffAt.getTime() - b.kickoffAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }

  // Secondary: venue (with numeric sorting for "Bane 1", "Bane 2", etc.)
  const venueDiff = compareVenues(a.venueName ?? null, b.venueName ?? null);
  if (venueDiff !== 0) {
    return venueDiff;
  }

  // Tertiary: group code
  return (a.groupCode ?? "").localeCompare(b.groupCode ?? "");
}

export type ScreenMatchSelection = {
  live: ScoreboardMatch[];
  upcoming: ScoreboardMatch[];
  results: ScoreboardMatch[];
};

/**
 * Pick the matches that fit on an unattended big screen, which nobody scrolls:
 * every live match, then the next ones, then the most recent results.
 *
 * Live cards, the highlight banner and the results heading take their space
 * from the table rows. Results keep a few rows of their own, except when only
 * knockout matches remain: then the whole route to the final comes first.
 */
export function selectScreenMatches(
  matches: ScoreboardMatch[],
  hasBanner = false,
): ScreenMatchSelection {
  const ordered = [...matches].sort(compareMatchesDefault);
  const live = ordered.filter((match) => isLiveMatch(match.status));
  const scheduled = ordered.filter((match) => match.status === "scheduled");
  const finalized = ordered
    .filter((match) => match.status === "finalized")
    .sort(
      (a, b) =>
        b.kickoffAt.getTime() - a.kickoffAt.getTime() ||
        compareMatchesDefault(a, b),
    );

  const liveCardRows = Math.ceil(live.length / SCREEN_LIVE_CARDS_PER_ROW);
  const rows =
    SCREEN_MATCH_ROWS -
    liveCardRows * SCREEN_LIVE_CARD_ROW_COST -
    (hasBanner ? SCREEN_BANNER_ROW_COST : 0);

  const onlyKnockoutLeft = scheduled.every((match) => !match.groupCode);
  const reservedForResults =
    onlyKnockoutLeft || finalized.length === 0
      ? 0
      : Math.min(finalized.length, SCREEN_MIN_RESULT_ROWS) +
        SCREEN_SECOND_TABLE_ROW_COST;
  const upcoming = scheduled.slice(0, Math.max(0, rows - reservedForResults));

  const rowsLeft =
    rows -
    upcoming.length -
    (upcoming.length > 0 ? SCREEN_SECOND_TABLE_ROW_COST : 0);

  return { live, upcoming, results: finalized.slice(0, Math.max(0, rowsLeft)) };
}

/**
 * Height of the group tables on the big screen, in em of their own text, so the
 * text can be made small enough for all of them to fit.
 */
export function measureStandings(
  rowsPerTable: number[],
  dense = false,
): {
  tables: number;
  heightEm: number;
} {
  const headHeightEm = dense
    ? SCREEN_DENSE_TABLE_HEAD_HEIGHT_EM
    : SCREEN_TABLE_HEAD_HEIGHT_EM;
  const heightEm = rowsPerTable.reduce(
    (total, rows) =>
      total + headHeightEm + Math.max(rows, 1) * SCREEN_TABLE_ROW_HEIGHT_EM,
    0,
  );
  return { tables: rowsPerTable.length, heightEm: Math.round(heightEm) };
}

export function formatCountdown(targetDate: Date): string {
  const now = new Date();
  const diffMs = targetDate.getTime() - now.getTime();

  if (diffMs <= 0) {
    return "Starter nå";
  }

  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) {
    return `Om ${diffDays}d ${diffHours % 24}t`;
  }
  if (diffHours > 0) {
    return `Om ${diffHours}t ${diffMins % 60}m`;
  }
  if (diffMins > 0) {
    return `Om ${diffMins} min`;
  }
  return "Om < 1 min";
}

export function deriveScheduleSummary(
  matches: ScoreboardMatch[],
): string | null {
  const dates = matches
    .map((match) => match.kickoffAt)
    .filter((date) => Number.isFinite(date.getTime()))
    .sort((left, right) => left.getTime() - right.getTime());

  if (dates.length === 0) {
    return null;
  }

  const start = dates[0];
  const end = dates[dates.length - 1];
  if (!start || !end) {
    return null;
  }
  const startKey = toLocalDateKey(start);
  const endKey = toLocalDateKey(end);

  if (startKey === endKey) {
    return formatDateOnly(start);
  }

  return `${formatDateOnly(start)} - ${formatDateOnly(end)}`;
}

function summarizeUnique(values: string[]): string | null {
  if (values.length === 0) {
    return null;
  }

  values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (values.length === 1) {
    return values[0] ?? null;
  }
  if (values.length === 2) {
    return `${values[0]} og ${values[1]}`;
  }
  return `${values[0]} + ${values.length - 1}`;
}

function collectUniqueValues(
  matches: ScoreboardMatch[],
  selector: (match: ScoreboardMatch) => string | null | undefined,
): string[] {
  const seen = new Set<string>();
  const values: string[] = [];

  for (const match of matches) {
    const value = selector(match)?.trim() ?? "";
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    values.push(value);
  }

  return values;
}

export function deriveVenueSummary(matches: ScoreboardMatch[]): string | null {
  const addresses = collectUniqueValues(matches, (match) => match.venueAddress);
  if (addresses.length > 0) {
    // Prefer venue addresses in public header metadata.
    return summarizeUnique(addresses);
  }

  const venueNames = collectUniqueValues(matches, (match) => match.venueName);
  return summarizeUnique(venueNames);
}

export function deriveOverlayMessage(data: ScoreboardData): string {
  return (
    data.overlayMessage ??
    data.matches.find((match) => match.highlight)?.highlight ??
    ""
  );
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function deriveSeasonTheme(date: Date): Exclude<SeasonTheme, "auto"> {
  const month = date.getMonth();
  if (month === 11) {
    return "christmas";
  }
  if (month === 10 || (month >= 0 && month <= 3)) {
    return "winter";
  }
  if (month === 4) {
    return "spring";
  }
  if (month >= 5 && month <= 7) {
    return "summer";
  }
  return "fall";
}

export function parseSeasonTheme(value: string | null): SeasonTheme | null {
  if (!value) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "jul" || normalized === "xmas") {
    return "christmas";
  }
  if (
    normalized === "auto" ||
    normalized === "christmas" ||
    normalized === "winter" ||
    normalized === "spring" ||
    normalized === "summer" ||
    normalized === "fall"
  ) {
    return normalized as SeasonTheme;
  }
  return null;
}

export function parseThemeSource(value: string | null): ThemeSource | null {
  if (!value) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "competition" || normalized === "season") {
    return normalized as ThemeSource;
  }
  return null;
}

function parseHexColor(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (cleaned.length === 3) {
    const r = Number.parseInt((cleaned[0] ?? "0").repeat(2), 16);
    const g = Number.parseInt((cleaned[1] ?? "0").repeat(2), 16);
    const b = Number.parseInt((cleaned[2] ?? "0").repeat(2), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)
      ? null
      : [r, g, b];
  }
  return null;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * toLinear(rgb[0]) +
    0.7152 * toLinear(rgb[1]) +
    0.0722 * toLinear(rgb[2])
  );
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  weightB: number,
): string {
  const weightA = 1 - weightB;
  const r = Math.round(a[0] * weightA + b[0] * weightB);
  const g = Math.round(a[1] * weightA + b[1] * weightB);
  const bl = Math.round(a[2] * weightA + b[2] * weightB);
  return `rgb(${r}, ${g}, ${bl})`;
}

/**
 * Builds a high-contrast scoreboard background gradient for a competition's
 * custom theme colors. When `secondaryColor` is configured as a light text
 * contrast color (e.g. `#F2F4FF` or `#FFFFFF`), keep the backdrop anchored in
 * `primaryColor` so white scoreboard text remains readable everywhere.
 */
export function buildCompetitionGradient(
  primaryColor: string,
  secondaryColor: string,
): string {
  const primaryRgb = parseHexColor(primaryColor);
  const secondaryRgb = parseHexColor(secondaryColor);

  if (primaryRgb && secondaryRgb && relativeLuminance(secondaryRgb) > 0.45) {
    const deeper = mixRgb(primaryRgb, [4, 10, 22], 0.45);
    const lifted = mixRgb(primaryRgb, secondaryRgb, 0.16);
    return `radial-gradient(circle at 86% 12%, rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, 0.14), transparent 48%), linear-gradient(145deg, ${primaryColor} 0%, ${lifted} 45%, ${deeper} 100%)`;
  }

  return `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`;
}

export function seasonGradient(theme: Exclude<SeasonTheme, "auto">): string {
  switch (theme) {
    case "christmas":
      return "linear-gradient(150deg, rgba(58,11,11,0.92) 0%, rgba(141,26,26,0.85) 45%, rgba(21,48,34,0.9) 100%)";
    case "winter":
      return "linear-gradient(150deg, rgba(7,22,43,0.92) 0%, rgba(18,53,84,0.84) 50%, rgba(20,42,74,0.9) 100%)";
    case "spring":
      return "linear-gradient(135deg, rgba(35,98,82,0.85) 0%, rgba(104,185,143,0.75) 48%, rgba(203,229,175,0.8) 100%)";
    case "summer":
      return "linear-gradient(135deg, rgba(20,71,120,0.78) 0%, rgba(62,158,189,0.72) 45%, rgba(255,209,120,0.7) 100%)";
    case "fall":
      return "linear-gradient(140deg, rgba(70,34,12,0.88) 0%, rgba(161,84,34,0.8) 45%, rgba(219,149,72,0.75) 100%)";
    default:
      return "linear-gradient(135deg, rgba(9,25,45,0.7) 0%, rgba(15,52,84,0.7) 100%)";
  }
}

export function generateTeamColor(name: string): string {
  // Generate a consistent color based on team name hash
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    const char = name.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }

  const hue = Math.abs(hash % 360);
  return `hsl(${hue}, 70%, 50%)`;
}

export function computeMatchStats(matches: ScoreboardMatch[]): {
  totalMatches: number;
  totalGoals: number;
  completedMatches: number;
  liveMatches: number;
} {
  let totalGoals = 0;
  let completedMatches = 0;
  let liveMatches = 0;

  for (const match of matches) {
    if (match.status === "finalized") {
      completedMatches++;
      totalGoals +=
        match.home.score +
        match.away.score +
        (match.home.extraTime ?? 0) +
        (match.away.extraTime ?? 0);
    } else if (isLiveMatch(match.status)) {
      liveMatches++;
      totalGoals +=
        match.home.score +
        match.away.score +
        (match.home.extraTime ?? 0) +
        (match.away.extraTime ?? 0);
    }
  }

  return {
    totalMatches: matches.length,
    totalGoals,
    completedMatches,
    liveMatches,
  };
}
