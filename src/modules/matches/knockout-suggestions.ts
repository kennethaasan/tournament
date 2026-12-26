import {
  buildStandings,
  findUnresolvedTies,
  type StandingMatch,
} from "./standings";

export type KnockoutSide = "home" | "away";

export type KnockoutMatchInput = StandingMatch & {
  id: string;
  code: string | null;
  groupCode: string | null;
  outcome: string | null;
  homeName: string | null;
  awayName: string | null;
  homeLabel: string | null;
  awayLabel: string | null;
};

export type KnockoutTeam = { entryId: string; name: string };

export type SlotResolution =
  | { type: "team"; team: KnockoutTeam }
  | { type: "tie"; candidates: KnockoutTeam[] }
  | { type: "waiting"; reason: string }
  | { type: "unknown" };

export type KnockoutSlot = {
  matchId: string;
  side: KnockoutSide;
  label: string;
  current: KnockoutTeam | null;
  /** Set for slots filled from a group; a team can only hold one of these. */
  groupCode: string | null;
  resolution: SlotResolution;
};

type SlotSource =
  | { type: "group"; groupCode: string; position: number }
  | { type: "match"; result: "winner" | "loser"; matchId: string };

const GROUP_POSITION_PATTERNS: Array<{ pattern: RegExp; position: number }> = [
  { pattern: /^(?:gruppe)?vinner(?:en)?$/, position: 1 },
  { pattern: /^(?:ener|førsteplass)(?:en)?$/, position: 1 },
  { pattern: /^(?:toer|andreplass)(?:en)?$/, position: 2 },
  { pattern: /^(?:treer|tredjeplass)(?:en)?$/, position: 3 },
];

/**
 * Works out which team belongs in each open knockout slot, based on the slot
 * labels ("Vinner gruppe A", "Toer gruppe B", "Vinner kvartfinale 1") and the
 * registered results. Only matches that have not started are considered.
 */
export function suggestKnockoutTeams(
  matches: KnockoutMatchInput[],
): KnockoutSlot[] {
  return matches
    .filter((match) => !match.groupCode && match.status === "scheduled")
    .flatMap((match) => [
      buildSlot(match, "home", matches),
      buildSlot(match, "away", matches),
    ])
    .filter((slot): slot is KnockoutSlot => slot !== null);
}

function buildSlot(
  match: KnockoutMatchInput,
  side: KnockoutSide,
  matches: KnockoutMatchInput[],
): KnockoutSlot | null {
  const label = side === "home" ? match.homeLabel : match.awayLabel;
  const current = teamOnSide(match, side);

  if (!label) {
    return null;
  }

  const source = parseSlotLabel(label, matches);

  return {
    matchId: match.id,
    side,
    label,
    current,
    groupCode: source?.type === "group" ? source.groupCode : null,
    resolution: resolveSource(source, matches),
  };
}

function parseSlotLabel(
  label: string,
  matches: KnockoutMatchInput[],
): SlotSource | null {
  const text = label.trim().toLocaleLowerCase("nb").replace(/\s+/g, " ");

  const groupMatch =
    /^(.+?) (?:av |i |fra )?(?:gruppe|pulje) (\S+)$/.exec(text) ?? null;
  if (groupMatch?.[1] && groupMatch[2]) {
    const position = parsePosition(groupMatch[1]);
    const groupCode = findGroupCode(groupMatch[2], matches);
    return position && groupCode
      ? { type: "group", groupCode, position }
      : null;
  }

  const resultMatch = /^(vinner|taper)(?:en)? (?:av )?(.+)$/.exec(text);
  if (!resultMatch?.[2]) {
    return null;
  }

  const code = normalizeCode(resultMatch[2]);
  const candidates = matches.filter(
    (match) => match.code && normalizeCode(match.code) === code,
  );
  const source = candidates[0];
  if (!source || candidates.length > 1) {
    return null;
  }

  return {
    type: "match",
    result: resultMatch[1] === "vinner" ? "winner" : "loser",
    matchId: source.id,
  };
}

function parsePosition(text: string): number | null {
  const numbered = /^(?:nr\.? ?|nummer )?(\d+)\.?(?: ?plass(?:en)?)?$/.exec(
    text,
  );
  if (numbered?.[1]) {
    const position = Number(numbered[1]);
    return position > 0 ? position : null;
  }

  return (
    GROUP_POSITION_PATTERNS.find(({ pattern }) => pattern.test(text))
      ?.position ?? null
  );
}

function findGroupCode(
  text: string,
  matches: KnockoutMatchInput[],
): string | null {
  return (
    matches.find((match) => match.groupCode?.toLocaleLowerCase("nb") === text)
      ?.groupCode ?? null
  );
}

function normalizeCode(code: string): string {
  return code
    .toLocaleLowerCase("nb")
    .replace(/kvartfinale/, "kf")
    .replace(/semifinale/, "sf")
    .replace(/[\s.-]/g, "");
}

function resolveSource(
  source: SlotSource | null,
  matches: KnockoutMatchInput[],
): SlotResolution {
  if (!source) {
    return { type: "unknown" };
  }

  return source.type === "group"
    ? resolveGroupPosition(source.groupCode, source.position, matches)
    : resolveMatchResult(source.matchId, source.result, matches);
}

function resolveGroupPosition(
  groupCode: string,
  position: number,
  matches: KnockoutMatchInput[],
): SlotResolution {
  const groupMatches = matches.filter((match) => match.groupCode === groupCode);

  const disputed = groupMatches.filter((match) => match.status === "disputed");
  if (disputed.length > 0) {
    return {
      type: "waiting",
      reason: `Gruppe ${groupCode} har en kamp i tvist`,
    };
  }

  const remaining = groupMatches.filter(
    (match) => match.status !== "finalized",
  ).length;
  if (remaining > 0) {
    return {
      type: "waiting",
      reason: `Venter på ${remaining} ${remaining === 1 ? "kamp" : "kamper"} i gruppe ${groupCode}`,
    };
  }

  const teams = new Map<string, KnockoutTeam & { id: string }>();
  for (const match of groupMatches) {
    for (const team of [teamOnSide(match, "home"), teamOnSide(match, "away")]) {
      if (team) {
        teams.set(team.entryId, { ...team, id: team.entryId });
      }
    }
  }

  const standing = buildStandings(groupMatches, teams.values())[position - 1];
  const team = standing ? teams.get(standing.entryId) : undefined;
  if (!team) {
    return { type: "unknown" };
  }

  const tie = findUnresolvedTies(groupMatches, teams.values()).find((ids) =>
    ids.includes(team.entryId),
  );
  if (tie) {
    return {
      type: "tie",
      candidates: tie
        .map((entryId) => teams.get(entryId))
        .filter((candidate) => candidate !== undefined)
        .map(({ entryId, name }) => ({ entryId, name }))
        .sort((left, right) => left.name.localeCompare(right.name, "nb")),
    };
  }

  return { type: "team", team: { entryId: team.entryId, name: team.name } };
}

function resolveMatchResult(
  matchId: string,
  result: "winner" | "loser",
  matches: KnockoutMatchInput[],
): SlotResolution {
  const match = matches.find((candidate) => candidate.id === matchId);
  if (!match) {
    return { type: "unknown" };
  }

  const name = match.code ?? "kampen";
  if (match.status === "disputed") {
    return { type: "waiting", reason: `${name} er i tvist` };
  }
  if (match.status !== "finalized") {
    return { type: "waiting", reason: `Venter på ${name}` };
  }

  const winningSide = winnerOf(match);
  if (!winningSide) {
    return {
      type: "waiting",
      reason: `${name} har ingen vinner. Før ekstraomganger eller straffer`,
    };
  }

  const losingSide = winningSide === "home" ? "away" : "home";
  const team = teamOnSide(
    match,
    result === "winner" ? winningSide : losingSide,
  );

  return team ? { type: "team", team } : { type: "unknown" };
}

function winnerOf(match: KnockoutMatchInput): KnockoutSide | null {
  switch (match.outcome) {
    case "home_win":
      return "home";
    case "away_win":
      return "away";
    default:
      return null;
  }
}

function teamOnSide(
  match: KnockoutMatchInput,
  side: KnockoutSide,
): KnockoutTeam | null {
  const entryId = side === "home" ? match.homeEntryId : match.awayEntryId;
  const name = side === "home" ? match.homeName : match.awayName;

  return entryId ? { entryId, name: name ?? "Ukjent lag" } : null;
}
