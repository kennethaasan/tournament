import { and, count, eq, inArray } from "drizzle-orm";
import { createProblem, type ProblemError } from "@/lib/errors/problem";
import { playerNameKey } from "@/lib/squads/player-names";
import {
  db,
  type TransactionClient,
  withTransaction,
} from "@/server/db/client";
import {
  entries,
  matchEvents,
  persons,
  squadMembers,
  squads,
  teamMemberships,
} from "@/server/db/schema";

export type SquadImportPlayer = {
  memberId?: string;
  membershipId?: string;
  person?: { firstName: string; lastName: string };
  /** Leave out to keep the number the player already has. */
  jerseyNumber?: number | null;
  /** The user has confirmed that this is another player with the same name. */
  allowSameName?: boolean;
};

export type SquadImportRemoval = {
  memberId: string;
  /** The user has been warned about the player's goals and cards. */
  confirmEvents?: boolean;
};

export type SquadImportInput = {
  squadId: string;
  players: SquadImportPlayer[];
  removals: SquadImportRemoval[];
  /** Throws when the user may only add players, not change existing ones. */
  assertCanModify: () => void;
};

export type SquadImportResult = {
  added: string[];
  updated: string[];
  removed: string[];
};

type Reader = typeof db | TransactionClient;

type ExistingMember = {
  id: string;
  personId: string;
  membershipId: string | null;
  jerseyNumber: number | null;
  name: string;
};

type Target =
  | { kind: "member"; member: ExistingMember; jerseyNumber: number | null }
  | {
      kind: "roster";
      membershipId: string;
      personId: string;
      name: string;
      jerseyNumber: number | null;
    }
  | {
      kind: "new";
      firstName: string;
      lastName: string;
      name: string;
      jerseyNumber: number | null;
    };

const UNIQUE_VIOLATION = "23505";

/** Number of goals, assists and cards each squad member is registered on. */
export async function countSquadMemberEvents(
  memberIds: string[],
  reader: Reader = db,
): Promise<Map<string, number>> {
  if (memberIds.length === 0) {
    return new Map();
  }

  const rows = await reader
    .select({ memberId: matchEvents.relatedMemberId, events: count() })
    .from(matchEvents)
    .where(inArray(matchEvents.relatedMemberId, memberIds))
    .groupBy(matchEvents.relatedMemberId);

  return new Map(
    rows.flatMap((row) => (row.memberId ? [[row.memberId, row.events]] : [])),
  );
}

/**
 * Saves a whole player list in one transaction: either every player is added,
 * updated and removed, or nothing is changed.
 */
export async function importSquadMembers(
  input: SquadImportInput,
): Promise<SquadImportResult> {
  try {
    return await withTransaction((tx) => runImport(tx, input));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw listChangedProblem(
        "Troppen ble endret av noen andre samtidig. Se over listen på nytt.",
      );
    }
    throw error;
  }
}

async function runImport(
  tx: TransactionClient,
  input: SquadImportInput,
): Promise<SquadImportResult> {
  // Two saved lists for the same squad must run one after the other.
  const [squad] = await tx
    .select({ id: squads.id, teamId: entries.teamId })
    .from(squads)
    .innerJoin(entries, eq(entries.id, squads.entryId))
    .where(eq(squads.id, input.squadId))
    .for("update", { of: squads });

  if (!squad) {
    throw createProblem({
      type: "https://tournament.app/problems/squad-not-found",
      title: "Troppen ble ikke funnet",
      status: 404,
      detail: "Oppdater siden og prøv igjen.",
    });
  }

  const members = await loadMembers(tx, squad.id);
  const roster = await loadActiveRoster(tx, squad.teamId);
  const targets = resolveTargets(input.players, members, roster);

  const removedMembers = resolveRemovals(input.removals, members, targets);
  await assertEventsConfirmed(tx, removedMembers, input.removals);

  const changedMembers = targets.flatMap((target) =>
    target.kind === "member" &&
    target.jerseyNumber !== target.member.jerseyNumber
      ? [target]
      : [],
  );
  if (removedMembers.length > 0 || changedMembers.length > 0) {
    input.assertCanModify();
  }

  assertUniqueNumbers(members, removedMembers, targets);

  if (removedMembers.length > 0) {
    await tx.delete(squadMembers).where(
      inArray(
        squadMembers.id,
        removedMembers.map((member) => member.id),
      ),
    );
  }

  if (changedMembers.length > 0) {
    // Clear the numbers first, so that two players can swap numbers.
    await tx
      .update(squadMembers)
      .set({ jerseyNumber: null })
      .where(
        inArray(
          squadMembers.id,
          changedMembers.map(({ member }) => member.id),
        ),
      );
    for (const { member, jerseyNumber } of changedMembers) {
      await tx
        .update(squadMembers)
        .set({ jerseyNumber, updatedAt: new Date() })
        .where(eq(squadMembers.id, member.id));
    }
  }

  const added: string[] = [];
  for (const target of targets) {
    if (target.kind === "member") {
      continue;
    }
    const { personId, membershipId } =
      target.kind === "roster"
        ? target
        : await createRosterPlayer(tx, squad.teamId, target);
    await tx.insert(squadMembers).values({
      squadId: squad.id,
      personId,
      membershipId,
      jerseyNumber: target.jerseyNumber,
    });
    added.push(target.name);
  }

  return {
    added,
    updated: changedMembers.map(({ member }) => member.name),
    removed: removedMembers.map((member) => member.name),
  };
}

async function loadMembers(
  tx: TransactionClient,
  squadId: string,
): Promise<ExistingMember[]> {
  const rows = await tx
    .select({
      id: squadMembers.id,
      personId: squadMembers.personId,
      membershipId: squadMembers.membershipId,
      jerseyNumber: squadMembers.jerseyNumber,
      firstName: persons.firstName,
      lastName: persons.lastName,
    })
    .from(squadMembers)
    .innerJoin(persons, eq(persons.id, squadMembers.personId))
    .where(eq(squadMembers.squadId, squadId));

  return rows.map(({ firstName, lastName, ...row }) => ({
    ...row,
    name: `${firstName} ${lastName}`.trim(),
  }));
}

async function loadActiveRoster(tx: TransactionClient, teamId: string) {
  const rows = await tx
    .select({
      membershipId: teamMemberships.id,
      personId: teamMemberships.personId,
      firstName: persons.firstName,
      lastName: persons.lastName,
    })
    .from(teamMemberships)
    .innerJoin(persons, eq(persons.id, teamMemberships.personId))
    .where(
      and(
        eq(teamMemberships.teamId, teamId),
        eq(teamMemberships.status, "active"),
      ),
    );

  return rows.map(({ firstName, lastName, ...row }) => ({
    ...row,
    name: `${firstName} ${lastName}`.trim(),
  }));
}

function resolveTargets(
  players: SquadImportPlayer[],
  members: ExistingMember[],
  roster: Awaited<ReturnType<typeof loadActiveRoster>>,
): Target[] {
  const membersById = new Map(members.map((member) => [member.id, member]));
  const membersByPerson = new Map(
    members.map((member) => [member.personId, member]),
  );
  const rosterById = new Map(
    roster.map((player) => [player.membershipId, player]),
  );
  const knownNames = new Set(
    [...members, ...roster].map((player) => playerNameKey(player.name)),
  );
  const listedPersonIds = new Set<string>();
  const assertListedOnce = (player: { personId: string; name: string }) => {
    if (listedPersonIds.has(player.personId)) {
      throw createProblem({
        type: "https://tournament.app/problems/squad-list/duplicate-player",
        title: "Samme spiller to ganger",
        status: 400,
        detail: `${player.name} står to ganger på listen.`,
      });
    }
    listedPersonIds.add(player.personId);
  };

  return players.map((player): Target => {
    if (player.person) {
      const firstName = player.person.firstName.trim();
      const lastName = player.person.lastName.trim();
      const name = `${firstName} ${lastName}`;
      const nameKey = playerNameKey(name);
      if (knownNames.has(nameKey) && !player.allowSameName) {
        throw listChangedProblem(
          `${name} står allerede i troppen, i stallen eller to ganger på listen. Se over listen på nytt.`,
        );
      }
      knownNames.add(nameKey);
      return {
        kind: "new",
        firstName,
        lastName,
        name,
        jerseyNumber: player.jerseyNumber ?? null,
      };
    }

    const rosterPlayer = player.membershipId
      ? rosterById.get(player.membershipId)
      : undefined;
    const member = player.memberId
      ? membersById.get(player.memberId)
      : rosterPlayer && membersByPerson.get(rosterPlayer.personId);
    if (member) {
      assertListedOnce(member);
      return {
        kind: "member",
        member,
        jerseyNumber:
          player.jerseyNumber === undefined
            ? member.jerseyNumber
            : player.jerseyNumber,
      };
    }
    if (rosterPlayer) {
      assertListedOnce(rosterPlayer);
      return {
        kind: "roster",
        ...rosterPlayer,
        jerseyNumber: player.jerseyNumber ?? null,
      };
    }
    throw listChangedProblem(
      "En av spillerne på listen er fjernet i mellomtiden. Se over listen på nytt.",
    );
  });
}

function resolveRemovals(
  removals: SquadImportRemoval[],
  members: ExistingMember[],
  targets: Target[],
): ExistingMember[] {
  const removedIds = new Set(removals.map((removal) => removal.memberId));
  const kept = targets.find(
    (target) => target.kind === "member" && removedIds.has(target.member.id),
  );
  if (kept?.kind === "member") {
    throw createProblem({
      type: "https://tournament.app/problems/squad-list/invalid-removal",
      title: "Spilleren står på listen",
      status: 400,
      detail: `${kept.member.name} kan ikke både stå på listen og fjernes.`,
    });
  }
  // A player somebody else has already removed needs no more work.
  return members.filter((member) => removedIds.has(member.id));
}

async function assertEventsConfirmed(
  tx: TransactionClient,
  removedMembers: ExistingMember[],
  removals: SquadImportRemoval[],
) {
  const confirmedIds = new Set(
    removals
      .filter((removal) => removal.confirmEvents)
      .map((removal) => removal.memberId),
  );
  const unconfirmed = removedMembers.filter(
    (member) => !confirmedIds.has(member.id),
  );
  const events = await countSquadMemberEvents(
    unconfirmed.map((member) => member.id),
    tx,
  );
  const withEvents = unconfirmed.filter((member) => events.has(member.id));
  if (withEvents.length > 0) {
    throw listChangedProblem(
      `${withEvents.map((member) => member.name).join(", ")} er registrert med mål eller kort. Se over hvem som skal fjernes.`,
    );
  }
}

function assertUniqueNumbers(
  members: ExistingMember[],
  removedMembers: ExistingMember[],
  targets: Target[],
) {
  const listedMembers = new Set(
    targets.flatMap((target) =>
      target.kind === "member" ? [target.member] : [],
    ),
  );
  const finalSquad = [
    ...targets.map((target) => ({
      name: target.kind === "member" ? target.member.name : target.name,
      jerseyNumber: target.jerseyNumber,
    })),
    ...members.filter(
      (member) =>
        !listedMembers.has(member) && !removedMembers.includes(member),
    ),
  ];

  const namesByNumber = new Map<number, string[]>();
  for (const { name, jerseyNumber } of finalSquad) {
    if (jerseyNumber !== null) {
      namesByNumber.set(jerseyNumber, [
        ...(namesByNumber.get(jerseyNumber) ?? []),
        name,
      ]);
    }
  }
  const duplicates = [...namesByNumber].filter(([, names]) => names.length > 1);
  if (duplicates.length > 0) {
    throw createProblem({
      type: "https://tournament.app/problems/squad-list/duplicate-number",
      title: "Samme draktnummer to ganger",
      status: 409,
      detail: duplicates
        .map(([number, names]) => `Nummer ${number}: ${names.join(" og ")}.`)
        .join(" "),
    });
  }
}

async function createRosterPlayer(
  tx: TransactionClient,
  teamId: string,
  player: { firstName: string; lastName: string },
): Promise<{ personId: string; membershipId: string }> {
  const [person] = await tx
    .insert(persons)
    .values({ firstName: player.firstName, lastName: player.lastName })
    .returning({ id: persons.id });
  if (!person) {
    throw new Error("Person could not be created");
  }

  const [membership] = await tx
    .insert(teamMemberships)
    .values({ teamId, personId: person.id, role: "player" })
    .returning({ id: teamMemberships.id });
  if (!membership) {
    throw new Error("Membership could not be created");
  }

  return { personId: person.id, membershipId: membership.id };
}

function listChangedProblem(detail: string): ProblemError {
  return createProblem({
    type: "https://tournament.app/problems/squad-list/changed",
    title: "Spillerlisten er ikke lagret",
    status: 409,
    detail,
  });
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ("code" in current && current.code === UNIQUE_VIOLATION) {
      return true;
    }
    current = current.cause;
  }
  return false;
}
