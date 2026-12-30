import type { ImportSquadMembersRequest } from "@/lib/api/squads-client";
import { playerNameKey, playerNameWords } from "@/lib/squads/player-names";

const MAX_JERSEY_NUMBER = 999;
const HEADER_WORDS = new Set([
  "nr",
  "nummer",
  "draktnummer",
  "drakt",
  "navn",
  "fornavn",
  "etternavn",
  "spiller",
  "spillere",
]);

/** The choice for a line that is a player who is not registered from before. */
export const NEW_PLAYER = "new";

export type PlayerListRow = {
  id: number;
  jerseyNumber: string;
  firstName: string;
  lastName: string;
  /** Candidate key or NEW_PLAYER when the user has chosen, otherwise null. */
  choice: string | null;
};

export type ParsedPlayerList = {
  rows: PlayerListRow[];
  /** The numbers are 1, 2, 3 … and may only be list numbering. */
  isNumberedFromOne: boolean;
};

export type SquadPlayer = {
  memberId: string;
  membershipId: string | null;
  name: string;
  jerseyNumber: number | null;
  eventCount: number;
};

export type RosterPlayer = {
  membershipId: string;
  name: string;
};

export type Candidate = {
  key: string;
  name: string;
  squadPlayer: SquadPlayer | null;
  membershipId: string | null;
};

export type ReviewedRow = {
  row: PlayerListRow;
  candidates: Candidate[];
  match: Candidate | null;
  needsChoice: boolean;
  /** The number the player gets when the list is saved. */
  jerseyNumber: number | null;
  errors: string[];
};

export type PlayerListReview = {
  rows: ReviewedRow[];
  missingPlayers: SquadPlayer[];
  hasErrors: boolean;
};

export function parsePlayerList(text: string): ParsedPlayerList {
  const lines = text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/\s+/g, " ")
        .replace(/^ ?[-•*–] /, "")
        .trim(),
    )
    .filter((line) => line && !isHeader(line));

  const rows = lines.map((line, index): PlayerListRow => {
    const { jerseyNumber, name } = splitNumber(line);
    return { id: index, jerseyNumber, ...splitName(name), choice: null };
  });

  return {
    rows,
    isNumberedFromOne:
      rows.length >= 3 &&
      rows.every((row, index) => row.jerseyNumber === String(index + 1)),
  };
}

function isHeader(line: string): boolean {
  return playerNameWords(line).every((word) => HEADER_WORDS.has(word));
}

function splitNumber(line: string): { jerseyNumber: string; name: string } {
  const trailing = line.match(
    /^(.+?)[\s,;:(#–-]+(?:nr\.? ?|# ?)?(\d{1,3})[).]?$/i,
  );
  const leading = line.match(/^(?:nr\.? ?|# ?)?(\d{1,3})(?!\d) ?([^\d].*)$/i);

  if (trailing?.[1] && trailing[2]) {
    // "3. Ola Nordmann 10": the first number only counts the lines.
    return {
      jerseyNumber: String(Number(trailing[2])),
      name: trailing[1].replace(/^\d{1,3}[.)] ?/, ""),
    };
  }
  if (leading?.[1] && leading[2]) {
    return {
      jerseyNumber: String(Number(leading[1])),
      name: leading[2].replace(/^[.):,;–-]+ ?/, ""),
    };
  }
  return { jerseyNumber: "", name: line };
}

function splitName(text: string): { firstName: string; lastName: string } {
  // Captain and goalkeeper marks such as "(K)".
  const name = text.replace(/\([^)]{0,4}\)/g, " ").trim();
  const surnameFirst = name.match(/^([^\s,]+), ?([^,]+)$/);
  if (surnameFirst?.[1] && surnameFirst[2]) {
    return { firstName: surnameFirst[2].trim(), lastName: surnameFirst[1] };
  }
  const words = name.split(/[\s,;]+/).filter(Boolean);
  if (words.length < 2) {
    return { firstName: words[0] ?? "", lastName: "" };
  }
  return {
    firstName: words.slice(0, -1).join(" "),
    lastName: words[words.length - 1] ?? "",
  };
}

export function reviewPlayerList(input: {
  rows: PlayerListRow[];
  squad: SquadPlayer[];
  roster: RosterPlayer[];
  removedMemberIds: ReadonlySet<string>;
  canModifyExisting: boolean;
}): PlayerListReview {
  const candidates = buildCandidates(input.squad, input.roster);
  const rows = input.rows.map((row) =>
    matchRow(row, candidates, input.canModifyExisting),
  );

  const listedMemberIds = new Set(
    rows.flatMap(({ match }) => match?.squadPlayer?.memberId ?? []),
  );
  const missingPlayers = input.squad.filter(
    (player) => !listedMemberIds.has(player.memberId),
  );

  addDuplicatePlayerErrors(rows);
  addDuplicateNumberErrors(
    rows,
    missingPlayers.filter(
      (player) => !input.removedMemberIds.has(player.memberId),
    ),
  );

  return {
    rows,
    missingPlayers,
    hasErrors: rows.some((row) => row.errors.length > 0),
  };
}

function buildCandidates(
  squad: SquadPlayer[],
  roster: RosterPlayer[],
): Candidate[] {
  const squadMembershipIds = new Set(
    squad.map((player) => player.membershipId),
  );
  return [
    ...squad.map((player) => ({
      key: `member:${player.memberId}`,
      name: player.name,
      squadPlayer: player,
      membershipId: player.membershipId,
    })),
    ...roster
      .filter((player) => !squadMembershipIds.has(player.membershipId))
      .map((player) => ({
        key: `membership:${player.membershipId}`,
        name: player.name,
        squadPlayer: null,
        membershipId: player.membershipId,
      })),
  ];
}

function matchRow(
  row: PlayerListRow,
  allCandidates: Candidate[],
  canModifyExisting: boolean,
): ReviewedRow {
  const name = `${row.firstName} ${row.lastName}`.trim();
  const exact = allCandidates.filter(
    (candidate) => playerNameKey(candidate.name) === playerNameKey(name),
  );
  const similar = allCandidates.filter(
    (candidate) =>
      !exact.includes(candidate) && isSimilarName(candidate.name, name),
  );
  const candidates = [...exact, ...similar];

  const chosen = candidates.find((candidate) => candidate.key === row.choice);
  const isChosenNew = row.choice === NEW_PLAYER;
  const match =
    chosen ?? (!isChosenNew && exact.length === 1 ? (exact[0] ?? null) : null);
  const needsChoice = candidates.length > 0 && !match && !isChosenNew;

  const errors: string[] = [];
  if (needsChoice) {
    errors.push("Velg om dette er en spiller som er registrert fra før.");
  } else if (!match) {
    if (!row.firstName.trim() || !row.lastName.trim()) {
      errors.push("Fyll inn både fornavn og etternavn.");
    } else if (/\d/.test(name)) {
      errors.push("Navnet inneholder tall.");
    }
  }

  const typedNumber = row.jerseyNumber.trim();
  const registeredNumber = match?.squadPlayer?.jerseyNumber ?? null;
  let jerseyNumber = registeredNumber;
  if (typedNumber && (canModifyExisting || !match?.squadPlayer)) {
    const parsed = Number(typedNumber);
    if (/^\d+$/.test(typedNumber) && parsed <= MAX_JERSEY_NUMBER) {
      jerseyNumber = parsed;
    } else {
      errors.push(
        `Draktnummeret må være et tall fra 0 til ${MAX_JERSEY_NUMBER}.`,
      );
    }
  }

  return { row, candidates, match, needsChoice, jerseyNumber, errors };
}

/** Spelling mistakes, missing middle names, or only a first name. */
function isSimilarName(left: string, right: string): boolean {
  const leftWords = playerNameWords(left);
  const rightWords = playerNameWords(right);
  const [shorter, longer] =
    leftWords.length <= rightWords.length
      ? [leftWords, rightWords]
      : [rightWords, leftWords];
  if (shorter.length === 0) {
    return false;
  }
  if (shorter.every((word) => longer.includes(word))) {
    return true;
  }
  const leftKey = playerNameKey(left);
  const rightKey = playerNameKey(right);
  const allowedDistance =
    Math.min(leftKey.length, rightKey.length) < 10 ? 1 : 2;
  return editDistance(leftKey, rightKey) <= allowedDistance;
}

function editDistance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length] ?? 0;
}

function addDuplicatePlayerErrors(rows: ReviewedRow[]) {
  rows.forEach((current, index) => {
    const earlier = rows.slice(0, index);
    if (current.match) {
      if (earlier.some(({ match }) => match?.key === current.match?.key)) {
        current.errors.push(`${current.match.name} står to ganger på listen.`);
      }
      return;
    }
    const key = playerNameKey(
      `${current.row.firstName} ${current.row.lastName}`,
    );
    const hasSameName = earlier.some(
      ({ row }) => playerNameKey(`${row.firstName} ${row.lastName}`) === key,
    );
    if (key && hasSameName && current.row.choice !== NEW_PLAYER) {
      current.needsChoice = true;
      current.errors.push("Navnet står to ganger på listen.");
    }
  });
}

function addDuplicateNumberErrors(
  rows: ReviewedRow[],
  remainingPlayers: SquadPlayer[],
) {
  for (const current of rows) {
    const { jerseyNumber } = current;
    if (jerseyNumber === null) {
      continue;
    }
    const otherRow = rows.find(
      (other) => other !== current && other.jerseyNumber === jerseyNumber,
    );
    const otherPlayer = remainingPlayers.find(
      (player) => player.jerseyNumber === jerseyNumber,
    );
    if (otherRow) {
      const name =
        `${otherRow.row.firstName} ${otherRow.row.lastName}`.trim() ||
        "en annen linje";
      current.errors.push(`Nummer ${jerseyNumber} står også på ${name}.`);
    } else if (otherPlayer) {
      current.errors.push(
        `Nummer ${jerseyNumber} har ${otherPlayer.name}, som ikke står på listen.`,
      );
    }
  }
}

export function toImportRequest(
  review: PlayerListReview,
  removedMemberIds: ReadonlySet<string>,
): ImportSquadMembersRequest {
  return {
    players: review.rows.map(({ row, match, jerseyNumber }) => {
      if (match?.squadPlayer) {
        return {
          member_id: match.squadPlayer.memberId,
          // Left out when unchanged, so that a newer number is not reset.
          ...(jerseyNumber !== match.squadPlayer.jerseyNumber && {
            jersey_number: jerseyNumber,
          }),
        };
      }
      if (match?.membershipId) {
        return {
          membership_id: match.membershipId,
          jersey_number: jerseyNumber,
        };
      }
      return {
        person: {
          first_name: row.firstName.trim(),
          last_name: row.lastName.trim(),
        },
        jersey_number: jerseyNumber,
        ...(row.choice === NEW_PLAYER && { allow_same_name: true }),
      };
    }),
    remove: review.missingPlayers
      .filter((player) => removedMemberIds.has(player.memberId))
      .map((player) => ({
        member_id: player.memberId,
        ...(player.eventCount > 0 && { confirm_events: true }),
      })),
  };
}
