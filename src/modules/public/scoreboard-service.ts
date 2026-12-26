import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { createProblem } from "@/lib/errors/problem";
import {
  buildBracketRoundMap,
  derivePlaceholderName,
  parseMatchMetadata,
} from "@/modules/matches/placeholder";
import { db } from "@/server/db/client";
import {
  competitions,
  editionSettings,
  editions,
  entries as entriesTable,
  groups,
  matchEvents,
  matches as matchesTable,
  persons,
  scoreboardHighlights,
  squadMembers,
  squads,
  teams,
  venues,
} from "@/server/db/schema";
import {
  getTeamManagersByTeamIds,
  resolvePrimaryManagerName,
} from "@/server/email/recipients";
import type {
  ScoreboardData,
  ScoreboardEntryPlayer,
  ScoreboardGroupTable,
  ScoreboardMatch,
  ScoreboardMatchSide,
  ScoreboardSection,
  ScoreboardStanding,
  ScoreboardTopScorer,
} from "./scoreboard-types";
import {
  DEFAULT_ROTATION,
  parseCompositeEditionSlug,
  type ScoreboardEdition,
} from "./scoreboard-types";

const DEFAULT_THEME = {
  primary_color: "#0B1F3A",
  secondary_color: "#FFFFFF",
  background_image_url: null as string | null,
};

const MATCH_STATUS_ORDER: Record<string, number> = {
  in_progress: 0,
  disputed: 1,
  scheduled: 2,
  finalized: 3,
};

const STANDING_STATUSES = new Set(["finalized", "disputed"]);

const TOP_SCORER_EVENTS = new Set([
  "goal",
  "penalty_goal",
  "assist",
  "yellow_card",
  "red_card",
]);

export type ScoreboardSelector =
  | { competitionSlug?: string | null; editionSlug: string }
  | { compositeSlug: string };

type EditionSelector = {
  competitionSlug: string | null;
  editionSlug: string;
};

type EditionRow = {
  id: string;
  label: string;
  slug: string;
  status: string;
  format: string;
  timezone: string;
  competitionId: string;
  competitionSlug: string;
  competitionName: string;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  startsAt?: Date | null;
  hasRules?: boolean;
  rotationSeconds: number;
  scoreboardModules: ScoreboardSection[];
  scoreboardTheme: ThemeRecord;
  publishedAt: Date | null;
};

type ThemeRecord = {
  primary_color: string;
  secondary_color: string;
  background_image_url: string | null;
};

type EntryRow = {
  id: string;
  name: string;
  status?: string | null;
  managerName?: string | null;
  squadCount?: number;
  players?: ScoreboardEntryPlayer[];
};

type MatchRow = {
  id: string;
  status: string;
  kickoffAt: Date | null;
  createdAt: Date;
  homeEntryId: string | null;
  awayEntryId: string | null;
  homeScore: number;
  awayScore: number;
  homeExtraTime: number | null;
  awayExtraTime: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  venueName: string | null;
  venueAddress?: string | null;
  code: string | null;
  groupId: string | null;
  groupCode: string | null;
  groupName: string | null;
  bracketId: string | null;
  metadata: unknown;
};

type ScorerEventRow = {
  eventType: string;
  personId: string | null;
  entryId: string | null;
  firstName: string | null;
  lastName: string | null;
  jerseyNumber: number | null;
};

type ScoreboardDependencies = {
  findEdition: (selector: EditionSelector) => Promise<EditionRow | null>;
  listEntries: (editionId: string) => Promise<EntryRow[]>;
  listMatches: (editionId: string) => Promise<MatchRow[]>;
  listScorerEvents: (editionId: string) => Promise<ScorerEventRow[]>;
  findActiveHighlight: (editionId: string, now: Date) => Promise<string | null>;
  now: () => Date;
};

const scoreboardDependencies: ScoreboardDependencies = {
  findEdition: (selector) => findEditionFromDatabase(selector),
  listEntries: (editionId) => listEntriesFromDatabase(editionId),
  listMatches: (editionId) => listMatchesFromDatabase(editionId),
  listScorerEvents: (editionId) => listScorerEventsFromDatabase(editionId),
  findActiveHighlight: (editionId, now) => fetchActiveHighlight(editionId, now),
  now: () => new Date(),
};

export async function getPublicScoreboard(
  selector: ScoreboardSelector,
  overrides: Partial<ScoreboardDependencies> = {},
): Promise<ScoreboardData> {
  const deps = { ...scoreboardDependencies, ...overrides };
  const normalizedSelector = normalizeSelector(selector);

  if (!normalizedSelector.editionSlug) {
    throw createProblem({
      type: "https://tournament.app/problems/scoreboard/invalid-slug",
      title: "Invalid slug",
      status: 400,
      detail: "The edition slug must be provided.",
    });
  }

  const editionRow = await deps.findEdition(normalizedSelector);

  if (!editionRow) {
    throw createProblem({
      type: "https://tournament.app/problems/scoreboard/edition-not-found",
      title: "Edition not found",
      status: 404,
      detail: "Check the scoreboard URL and try again.",
    });
  }

  const [entries, matches, scorerEvents, highlight] = await Promise.all([
    deps.listEntries(editionRow.id),
    deps.listMatches(editionRow.id),
    deps.listScorerEvents(editionRow.id),
    deps.findActiveHighlight(editionRow.id, deps.now()),
  ]);

  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));

  const scoreboardMatches = buildMatches(matches, entryMap, highlight);
  const standings = buildStandings(matches, entryMap);
  const tables = buildGroupTables(matches, entryMap);
  const topScorers = buildTopScorers(scorerEvents, entryMap);
  const rotation = selectRotation(
    editionRow.scoreboardModules,
    scoreboardMatches,
    standings,
    topScorers,
    tables,
  );
  const entryList = Array.from(entryMap.values()).map((entry) => ({
    id: entry.id,
    name: entry.name,
    ...(entry.status === "approved" || entry.status === "pending"
      ? { status: entry.status as "approved" | "pending" }
      : {}),
    ...(entry.managerName !== undefined
      ? { managerName: entry.managerName }
      : {}),
    ...(entry.squadCount !== undefined ? { squadCount: entry.squadCount } : {}),
    ...(entry.players !== undefined ? { players: entry.players } : {}),
  }));

  return {
    edition: mapEditionRowToDto(editionRow),
    matches: scoreboardMatches,
    standings,
    tables,
    topScorers,
    rotation,
    overlayMessage: highlight,
    entries: entryList,
  };
}

function normalizeSelector(selector: ScoreboardSelector): EditionSelector {
  if ("compositeSlug" in selector) {
    return parseCompositeEditionSlug(selector.compositeSlug);
  }

  return {
    competitionSlug: selector.competitionSlug ?? null,
    editionSlug: selector.editionSlug,
  };
}

async function findEditionFromDatabase(
  selector: EditionSelector,
): Promise<EditionRow | null> {
  const query = db
    .select({
      id: editions.id,
      label: editions.label,
      slug: editions.slug,
      status: editions.status,
      format: editions.format,
      timezone: editions.timezone,
      competitionId: editions.competitionId,
      competitionSlug: competitions.slug,
      competitionName: competitions.name,
      registrationOpensAt: editions.registrationOpensAt,
      registrationClosesAt: editions.registrationClosesAt,
      rotationSeconds: editionSettings.scoreboardRotationSeconds,
      registrationRequirements: editionSettings.registrationRequirements,
      rulesetNotes: editionSettings.rulesetNotes,
      scoreboardTheme: editionSettings.scoreboardTheme,
      publishedAt: editions.updatedAt,
    })
    .from(editions)
    .innerJoin(competitions, eq(competitions.id, editions.competitionId))
    .leftJoin(editionSettings, eq(editionSettings.editionId, editions.id));

  const rows = selector.competitionSlug
    ? await query
        .where(
          and(
            eq(competitions.slug, selector.competitionSlug),
            eq(editions.slug, selector.editionSlug),
          ),
        )
        .limit(1)
    : await query.where(eq(editions.slug, selector.editionSlug)).limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  const rotationSeconds = normalizeRotationSeconds(row.rotationSeconds);
  const theme = normalizeThemeRecord(row.scoreboardTheme);
  const modules = extractScoreboardModules(row.registrationRequirements);
  const startsAt = extractTournamentStartsAt(row.registrationRequirements);

  return {
    id: row.id,
    label: row.label,
    slug: row.slug,
    status: row.status,
    format: row.format,
    timezone: row.timezone,
    competitionId: row.competitionId,
    competitionSlug: row.competitionSlug,
    competitionName: row.competitionName,
    registrationOpensAt: row.registrationOpensAt,
    registrationClosesAt: row.registrationClosesAt,
    startsAt,
    hasRules: Boolean(row.rulesetNotes?.trim()),
    rotationSeconds,
    scoreboardModules: modules,
    scoreboardTheme: theme,
    publishedAt: row.publishedAt,
  };
}

async function listEntriesFromDatabase(editionId: string): Promise<EntryRow[]> {
  const rows = await db
    .select({
      id: entriesTable.id,
      teamId: teams.id,
      name: teams.name,
      contactName: teams.contactName,
      status: entriesTable.status,
    })
    .from(entriesTable)
    .innerJoin(teams, eq(entriesTable.teamId, teams.id))
    .where(
      and(
        eq(entriesTable.editionId, editionId),
        eq(entriesTable.status, "approved"),
      ),
    )
    .orderBy(asc(teams.name));

  const teamIds = rows.map((row) => row.teamId);
  const entryIds = rows.map((row) => row.id);

  const [managersByTeam, playerRows] = await Promise.all([
    getTeamManagersByTeamIds(teamIds),
    entryIds.length > 0
      ? db
          .select({
            entryId: squads.entryId,
            firstName: persons.firstName,
            lastName: persons.lastName,
            preferredName: persons.preferredName,
            jerseyNumber: squadMembers.jerseyNumber,
            position: squadMembers.position,
          })
          .from(squads)
          .innerJoin(squadMembers, eq(squadMembers.squadId, squads.id))
          .innerJoin(persons, eq(persons.id, squadMembers.personId))
          .where(inArray(squads.entryId, entryIds))
      : Promise.resolve([]),
  ]);

  const playersByEntry = new Map<string, ScoreboardEntryPlayer[]>();
  const sortedPlayerRows = [...playerRows].sort((left, right) => {
    const leftNum = left.jerseyNumber ?? Number.MAX_SAFE_INTEGER;
    const rightNum = right.jerseyNumber ?? Number.MAX_SAFE_INTEGER;
    if (leftNum !== rightNum) {
      return leftNum - rightNum;
    }
    const lastCmp = left.lastName.localeCompare(right.lastName, "nb");
    if (lastCmp !== 0) {
      return lastCmp;
    }
    return left.firstName.localeCompare(right.firstName, "nb");
  });

  for (const player of sortedPlayerRows) {
    const list = playersByEntry.get(player.entryId) ?? [];
    const name =
      player.preferredName?.trim() ||
      `${player.firstName} ${player.lastName}`.trim();
    if (name && list.length < 100) {
      list.push({
        name,
        jerseyNumber: player.jerseyNumber ?? null,
        position: player.position?.trim() || null,
      });
      playersByEntry.set(player.entryId, list);
    }
  }

  return rows.map((row) => {
    const managers = managersByTeam.get(row.teamId) ?? [];
    const players = playersByEntry.get(row.id) ?? [];
    return {
      id: row.id,
      name: row.name,
      status: row.status,
      managerName: resolvePrimaryManagerName(row.contactName, managers),
      squadCount: players.length,
      players,
    };
  });
}

async function listMatchesFromDatabase(editionId: string) {
  return db
    .select({
      id: matchesTable.id,
      status: matchesTable.status,
      kickoffAt: matchesTable.kickoffAt,
      createdAt: matchesTable.createdAt,
      homeEntryId: matchesTable.homeEntryId,
      awayEntryId: matchesTable.awayEntryId,
      homeScore: matchesTable.homeScore,
      awayScore: matchesTable.awayScore,
      homeExtraTime: matchesTable.homeExtraTime,
      awayExtraTime: matchesTable.awayExtraTime,
      homePenalties: matchesTable.homePenalties,
      awayPenalties: matchesTable.awayPenalties,
      venueName: venues.name,
      venueAddress: venues.address,
      code: matchesTable.code,
      groupId: matchesTable.groupId,
      groupCode: groups.code,
      groupName: groups.name,
      bracketId: matchesTable.bracketId,
      metadata: matchesTable.metadata,
    })
    .from(matchesTable)
    .leftJoin(venues, eq(venues.id, matchesTable.venueId))
    .leftJoin(groups, eq(groups.id, matchesTable.groupId))
    .where(eq(matchesTable.editionId, editionId))
    .orderBy(asc(matchesTable.kickoffAt), asc(matchesTable.createdAt));
}

async function listScorerEventsFromDatabase(editionId: string) {
  return db
    .select({
      eventType: matchEvents.eventType,
      personId: persons.id,
      entryId: squads.entryId,
      firstName: persons.firstName,
      lastName: persons.lastName,
      jerseyNumber: squadMembers.jerseyNumber,
    })
    .from(matchEvents)
    .innerJoin(matchesTable, eq(matchesTable.id, matchEvents.matchId))
    .innerJoin(squadMembers, eq(squadMembers.id, matchEvents.relatedMemberId))
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .innerJoin(persons, eq(persons.id, squadMembers.personId))
    .where(eq(matchesTable.editionId, editionId));
}

async function fetchActiveHighlight(editionId: string, now: Date) {
  const [highlight] = await db
    .select({ message: scoreboardHighlights.message })
    .from(scoreboardHighlights)
    .where(
      and(
        eq(scoreboardHighlights.editionId, editionId),
        gt(scoreboardHighlights.expiresAt, now),
      ),
    )
    .orderBy(desc(scoreboardHighlights.expiresAt))
    .limit(1);

  return highlight?.message ?? null;
}

function buildMatches(
  rows: MatchRow[],
  entryMap: Map<string, EntryRow>,
  highlight: string | null,
): ScoreboardMatch[] {
  const matches: ScoreboardMatch[] = [];
  const bracketRounds = buildBracketRoundMap(
    rows.map((row) => ({ bracketId: row.bracketId, metadata: row.metadata })),
  );

  for (const row of rows) {
    const kickoffAt = row.kickoffAt ?? row.createdAt;
    const home = buildMatchSide("home", row, entryMap, bracketRounds);
    const away = buildMatchSide("away", row, entryMap, bracketRounds);

    if (!home || !away) {
      continue;
    }

    matches.push({
      id: row.id,
      status: row.status as ScoreboardMatch["status"],
      kickoffAt,
      code: row.code ?? null,
      groupCode: row.groupCode ?? null,
      home: {
        ...home,
        score: row.homeScore ?? 0,
        extraTime: row.homeExtraTime ?? null,
        penalties: row.homePenalties ?? null,
      },
      away: {
        ...away,
        score: row.awayScore ?? 0,
        extraTime: row.awayExtraTime ?? null,
        penalties: row.awayPenalties ?? null,
      },
      highlight,
      venueName: row.venueName ?? null,
      venueAddress: row.venueAddress ?? null,
    });
  }

  return matches.sort((left, right) => {
    const leftOrder = MATCH_STATUS_ORDER[left.status] ?? 99;
    const rightOrder = MATCH_STATUS_ORDER[right.status] ?? 99;

    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.kickoffAt.getTime() - right.kickoffAt.getTime();
  });
}

function buildMatchSide(
  side: "home" | "away",
  row: MatchRow,
  entryMap: Map<string, EntryRow>,
  bracketRounds: Map<string, number>,
): ScoreboardMatchSide | null {
  const entryId = side === "home" ? row.homeEntryId : row.awayEntryId;
  const score = side === "home" ? (row.homeScore ?? 0) : (row.awayScore ?? 0);

  if (entryId) {
    const entry = entryMap.get(entryId);
    if (!entry) {
      return null;
    }
    return {
      entryId: entry.id,
      name: entry.name,
      score,
    };
  }

  const metadata = parseMatchMetadata(row.metadata);
  const source = side === "home" ? metadata.homeSource : metadata.awaySource;
  const label = side === "home" ? metadata.homeLabel : metadata.awayLabel;
  if (label) {
    return {
      entryId: null,
      name: label,
      score,
    };
  }
  const placeholder = derivePlaceholderName(source, bracketRounds);

  if (!placeholder) {
    return {
      entryId: null,
      name: "TBD",
      score,
    };
  }

  return {
    entryId: null,
    name: placeholder,
    score,
  };
}

function buildStandings(
  matches: MatchRow[],
  entryMap: Map<string, EntryRow>,
  entryIds?: Set<string>,
): ScoreboardStanding[] {
  const stats = new Map<string, ScoreboardStanding>();

  for (const entry of entryMap.values()) {
    if (entryIds && !entryIds.has(entry.id)) {
      continue;
    }
    stats.set(entry.id, {
      entryId: entry.id,
      position: 0,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      fairPlayScore: 0,
    });
  }

  for (const match of matches) {
    if (
      !match.homeEntryId ||
      !match.awayEntryId ||
      !STANDING_STATUSES.has(match.status)
    ) {
      continue;
    }

    const home = stats.get(match.homeEntryId);
    const away = stats.get(match.awayEntryId);
    if (!home || !away) {
      continue;
    }

    home.played += 1;
    away.played += 1;

    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  const baseStandings = Array.from(stats.values()).map((row) => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst,
  }));

  const standings = applyTieBreakers(baseStandings, matches, entryMap);

  return standings.map((standing, index) => ({
    ...standing,
    position: index + 1,
  }));
}

function buildGroupTables(
  matches: MatchRow[],
  entryMap: Map<string, EntryRow>,
): ScoreboardGroupTable[] {
  const groupMap = new Map<
    string,
    { id: string; code: string; name: string | null }
  >();

  for (const match of matches) {
    if (!match.groupId || !match.groupCode) {
      continue;
    }
    if (!groupMap.has(match.groupId)) {
      groupMap.set(match.groupId, {
        id: match.groupId,
        code: match.groupCode,
        name: match.groupName ?? null,
      });
    }
  }

  const tables: ScoreboardGroupTable[] = [];

  for (const group of groupMap.values()) {
    const groupMatches = matches.filter((match) => match.groupId === group.id);
    const entryIds = new Set<string>();
    for (const match of groupMatches) {
      if (match.homeEntryId) {
        entryIds.add(match.homeEntryId);
      }
      if (match.awayEntryId) {
        entryIds.add(match.awayEntryId);
      }
    }

    if (!entryIds.size) {
      continue;
    }

    const standings = buildStandings(groupMatches, entryMap, entryIds);
    tables.push({
      groupId: group.id,
      groupCode: group.code,
      groupName: group.name,
      standings,
    });
  }

  return tables.sort((left, right) =>
    left.groupCode.localeCompare(right.groupCode, "nb"),
  );
}

function buildTopScorers(
  events: ScorerEventRow[],
  entryMap: Map<string, EntryRow>,
): ScoreboardTopScorer[] {
  type InternalTopScorer = ScoreboardTopScorer & {
    jerseyNumber?: number | null;
  };
  const scorers = new Map<string, InternalTopScorer>();

  for (const event of events) {
    if (!event.entryId || !event.personId) {
      continue;
    }

    if (!TOP_SCORER_EVENTS.has(event.eventType)) {
      continue;
    }

    const key = `${event.entryId}:${event.personId}`;
    const jerseyNumber = event.jerseyNumber;
    const name = buildPersonName(event.firstName, event.lastName);

    let scorer = scorers.get(key);

    if (!scorer) {
      scorer = {
        personId: event.personId,
        entryId: event.entryId,
        name,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        jerseyNumber,
      } satisfies ScoreboardTopScorer;
      scorers.set(key, scorer);
    } else if (scorer.jerseyNumber == null && jerseyNumber != null) {
      scorer.jerseyNumber = jerseyNumber;
    }

    switch (event.eventType) {
      case "goal":
      case "penalty_goal":
        scorer.goals += 1;
        break;
      case "assist":
        scorer.assists += 1;
        break;
      case "yellow_card":
        scorer.yellowCards += 1;
        break;
      case "red_card":
        scorer.redCards += 1;
        break;
      default:
        break;
    }
  }

  return Array.from(scorers.values())
    .sort((left, right) => {
      if (right.goals !== left.goals) {
        return right.goals - left.goals;
      }
      return left.name.localeCompare(right.name, "nb");
    })
    .slice(0, 100)
    .map((scorer) => ({
      ...scorer,
      name: scorer.name || entryMap.get(scorer.entryId)?.name || "Ukjent",
    }));
}

function mapEditionRowToDto(row: EditionRow): ScoreboardEdition {
  return {
    id: row.id,
    competitionId: row.competitionId,
    competitionSlug: row.competitionSlug,
    competitionName: row.competitionName,
    label: row.label,
    slug: row.slug,
    status: row.status as ScoreboardEdition["status"],
    format: row.format as ScoreboardEdition["format"],
    timezone: row.timezone,
    publishedAt: row.publishedAt,
    startsAt: row.startsAt ?? null,
    hasRules: row.hasRules ?? false,
    registrationWindow: {
      opensAt: row.registrationOpensAt,
      closesAt: row.registrationClosesAt,
    },
    scoreboardRotationSeconds: row.rotationSeconds,
    scoreboardTheme: {
      primaryColor: row.scoreboardTheme.primary_color,
      secondaryColor: row.scoreboardTheme.secondary_color,
      backgroundImageUrl: row.scoreboardTheme.background_image_url,
    },
  };
}

function extractTournamentStartsAt(input: unknown): Date | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const value =
    record.tournament_starts_at ??
    record.tournamentStartsAt ??
    record.starts_at ??
    record.startsAt ??
    null;

  if (typeof value !== "string") {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeThemeRecord(input: unknown): ThemeRecord {
  if (!input || typeof input !== "object") {
    return { ...DEFAULT_THEME };
  }

  const record = input as Record<string, unknown>;
  return {
    primary_color:
      typeof record.primary_color === "string"
        ? record.primary_color
        : DEFAULT_THEME.primary_color,
    secondary_color:
      typeof record.secondary_color === "string"
        ? record.secondary_color
        : DEFAULT_THEME.secondary_color,
    background_image_url:
      typeof record.background_image_url === "string"
        ? record.background_image_url
        : null,
  };
}

function normalizeRotationSeconds(value?: number | null) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 5;
  }

  return Math.max(2, Math.floor(value));
}

function buildPersonName(first: string | null, last: string | null) {
  const parts = [first?.trim(), last?.trim()].filter(Boolean);
  return parts.join(" ");
}

function _formatPersonNameWithJersey(
  first: string | null,
  last: string | null,
  jerseyNumber: number | null,
): string {
  const name = buildPersonName(first, last);
  if (!name) {
    return "";
  }
  if (jerseyNumber == null) {
    return name;
  }
  return `${name} (#${jerseyNumber})`;
}

function _formatScorerName(
  name: string,
  jerseyNumber: number | null | undefined,
  fallbackName?: string,
): string {
  const base = name || fallbackName || "Ukjent";
  if (jerseyNumber == null) {
    return base;
  }
  return `${base} (#${jerseyNumber})`;
}

function selectRotation(
  configured: ScoreboardSection[],
  matches: ScoreboardMatch[],
  standings: ScoreboardStanding[],
  topScorers: ScoreboardTopScorer[],
  tables: ScoreboardGroupTable[],
) {
  const sections = new Set(configured.length ? configured : DEFAULT_ROTATION);

  if (
    !matches.some(
      (match) => match.status === "in_progress" || match.status === "disputed",
    )
  ) {
    sections.delete("live_matches");
  }

  if (!matches.some((match) => match.status === "scheduled")) {
    sections.delete("upcoming");
  }

  if (!standings.length && tables.length === 0) {
    sections.delete("standings");
  }

  if (!topScorers.length) {
    sections.delete("top_scorers");
  }

  if (!sections.size) {
    return DEFAULT_ROTATION;
  }

  return Array.from(sections);
}

function normalizeModules(input: unknown): ScoreboardSection[] {
  if (!Array.isArray(input)) {
    return [...DEFAULT_ROTATION];
  }

  const modules = input.filter((value): value is ScoreboardSection =>
    DEFAULT_ROTATION.includes(value as ScoreboardSection),
  );

  return modules.length ? Array.from(new Set(modules)) : [...DEFAULT_ROTATION];
}

function extractScoreboardModules(input: unknown): ScoreboardSection[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return [...DEFAULT_ROTATION];
  }

  const record = input as Record<string, unknown>;

  return normalizeModules(
    record.scoreboard_modules ?? record.scoreboardModules ?? null,
  );
}

type StandingsRow = ScoreboardStanding & { goalDifference: number };

function applyTieBreakers(
  standings: StandingsRow[],
  matches: MatchRow[],
  entryMap: Map<string, EntryRow>,
): StandingsRow[] {
  const grouped = new Map<string, StandingsRow[]>();

  for (const row of standings) {
    const key = `${row.points}:${row.goalDifference}:${row.goalsFor}`;
    const collection = grouped.get(key) ?? [];
    collection.push(row);
    grouped.set(key, collection);
  }

  const resolved: StandingsRow[] = [];
  for (const group of grouped.values()) {
    if (group.length === 1) {
      const single = group[0];
      if (single) {
        resolved.push(single);
      }
      continue;
    }

    const headToHead = buildHeadToHeadStats(group, matches);
    const sorted = [...group].sort((left, right) => {
      const leftH2H = headToHead.get(left.entryId);
      const rightH2H = headToHead.get(right.entryId);

      if (leftH2H && rightH2H) {
        if (rightH2H.points !== leftH2H.points) {
          return rightH2H.points - leftH2H.points;
        }
        if (rightH2H.goalDifference !== leftH2H.goalDifference) {
          return rightH2H.goalDifference - leftH2H.goalDifference;
        }
        if (rightH2H.goalsFor !== leftH2H.goalsFor) {
          return rightH2H.goalsFor - leftH2H.goalsFor;
        }
      }

      const leftFairPlay = left.fairPlayScore ?? 0;
      const rightFairPlay = right.fairPlayScore ?? 0;
      if (leftFairPlay !== rightFairPlay) {
        return leftFairPlay - rightFairPlay;
      }

      const leftName = entryMap.get(left.entryId)?.name ?? left.entryId;
      const rightName = entryMap.get(right.entryId)?.name ?? right.entryId;
      return leftName.localeCompare(rightName, "nb");
    });

    resolved.push(...sorted);
  }

  return resolved.sort((left, right) => {
    if (right.points !== left.points) {
      return right.points - left.points;
    }
    if (right.goalDifference !== left.goalDifference) {
      return right.goalDifference - left.goalDifference;
    }
    if (right.goalsFor !== left.goalsFor) {
      return right.goalsFor - left.goalsFor;
    }
    return 0;
  });
}

function buildHeadToHeadStats(group: StandingsRow[], matches: MatchRow[]) {
  const ids = new Set(group.map((row) => row.entryId));
  const stats = new Map<string, StandingsRow>();

  for (const row of group) {
    stats.set(row.entryId, {
      ...row,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
    });
  }

  for (const match of matches) {
    if (
      !match.homeEntryId ||
      !match.awayEntryId ||
      !STANDING_STATUSES.has(match.status)
    ) {
      continue;
    }

    if (!ids.has(match.homeEntryId) || !ids.has(match.awayEntryId)) {
      continue;
    }

    const home = stats.get(match.homeEntryId);
    const away = stats.get(match.awayEntryId);
    if (!home || !away) {
      continue;
    }

    home.played += 1;
    away.played += 1;

    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  for (const row of stats.values()) {
    row.goalDifference = row.goalsFor - row.goalsAgainst;
  }

  return stats;
}
