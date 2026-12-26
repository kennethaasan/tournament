import { randomBytes } from "node:crypto";
import { APIError } from "better-auth";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { createProblem } from "@/lib/errors/problem";
import { logger } from "@/lib/logger/powertools";
import { __internal as competitionsInternal } from "@/modules/competitions/service";
import { type AuthContext, auth } from "@/server/auth";
import { db, withTransaction } from "@/server/db/client";
import {
  accounts,
  competitions,
  editionSettings,
  editions,
  entries,
  squadMembers,
  squads,
  teams,
  userRoles,
  users,
} from "@/server/db/schema";
import { sendEntrySubmittedEmails } from "@/server/email/action-emails";
import {
  getTeamManagersByTeamIds,
  resolvePrimaryManagerName,
} from "@/server/email/recipients";

export type RegistrationStatus = "open" | "not_open_yet" | "closed" | "locked";

export type PublicRegistrationInfo = {
  competition: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
  };
  edition: {
    id: string;
    label: string;
    slug: string;
    format: "round_robin" | "knockout" | "hybrid";
    timezone: string;
    status: "draft" | "published" | "archived";
    registration_window: {
      opens_at: string | null;
      closes_at: string | null;
    };
    contact_email: string | null;
    contact_phone: string | null;
    entries_locked_at: string | null;
    starts_at: string | null;
    has_rules: boolean;
    registration_status: RegistrationStatus;
  };
  entries: Array<{
    id: string;
    team_name: string;
    status: "pending" | "approved";
    submitted_at: string | null;
    manager_name: string | null;
    squad_count: number;
  }>;
};

export type PublicRegistrationInput = {
  competitionSlug: string;
  editionSlug: string;
  teamName: string;
  contactName?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  notes?: string | null;
  password?: string | null;
  auth: AuthContext | null;
  requestHeaders: Headers;
};

export type PublicRegistrationResult = {
  team: {
    id: string;
    name: string;
    slug: string;
    contact_name: string | null;
    contact_email: string | null;
    contact_phone: string | null;
  };
  entry: {
    id: string;
    edition_id: string;
    team_id: string;
    status: "pending" | "approved" | "rejected" | "withdrawn";
    submitted_at: string | null;
  };
  squad: {
    id: string;
    entry_id: string;
    locked_at: string | null;
  };
  account: {
    email: string;
    created: boolean;
    authenticated: boolean;
    has_custom_password: boolean;
  };
  dashboard_urls: {
    squad: string;
    roster: string;
    dashboard: string;
  };
};

const emailSchema = z.string().trim().email().max(254);

type EditionLookup = {
  competition: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
  };
  edition: {
    id: string;
    label: string;
    slug: string;
    format: "round_robin" | "knockout" | "hybrid";
    timezone: string;
    status: "draft" | "published" | "archived";
    registrationOpensAt: Date | null;
    registrationClosesAt: Date | null;
    contactEmail: string | null;
    contactPhone: string | null;
  };
  entriesLockedAt: Date | null;
  startsAt: Date | null;
  hasRules: boolean;
};

function extractEntriesLockedAt(input: unknown): Date | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }

  const record = input as Record<string, unknown>;
  const value = record.entries_locked_at ?? record.entriesLockedAt ?? null;
  if (typeof value !== "string") {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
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

export function resolveRegistrationStatus(options: {
  opensAt: Date | null;
  closesAt: Date | null;
  entriesLockedAt: Date | null;
  now?: Date;
}): RegistrationStatus {
  const now = options.now ?? new Date();

  if (options.entriesLockedAt) {
    return "locked";
  }

  if (options.opensAt && now < options.opensAt) {
    return "not_open_yet";
  }

  if (options.closesAt && now > options.closesAt) {
    return "closed";
  }

  return "open";
}

async function findPublishedEdition(
  competitionSlug: string,
  editionSlug: string,
): Promise<EditionLookup> {
  const normalizedCompetitionSlug = competitionSlug.trim().toLowerCase();
  const normalizedEditionSlug = editionSlug.trim().toLowerCase();

  const rows = await db
    .select({
      competitionId: competitions.id,
      competitionName: competitions.name,
      competitionSlug: competitions.slug,
      competitionDescription: competitions.description,
      editionId: editions.id,
      editionLabel: editions.label,
      editionSlug: editions.slug,
      editionFormat: editions.format,
      editionTimezone: editions.timezone,
      editionStatus: editions.status,
      registrationOpensAt: editions.registrationOpensAt,
      registrationClosesAt: editions.registrationClosesAt,
      contactEmail: editions.contactEmail,
      contactPhone: editions.contactPhone,
      registrationRequirements: editionSettings.registrationRequirements,
      rulesetNotes: editionSettings.rulesetNotes,
    })
    .from(editions)
    .innerJoin(competitions, eq(competitions.id, editions.competitionId))
    .leftJoin(editionSettings, eq(editionSettings.editionId, editions.id))
    .where(
      and(
        eq(competitions.slug, normalizedCompetitionSlug),
        isNull(competitions.archivedAt),
        eq(editions.slug, normalizedEditionSlug),
        eq(editions.status, "published"),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw createProblem({
      type: "https://tournament.app/problems/edition-not-found",
      title: "Utgaven ble ikke funnet",
      status: 404,
      detail:
        "Utgaven finnes ikke eller er ikke publisert for offentlig påmelding.",
    });
  }

  return {
    competition: {
      id: row.competitionId,
      name: row.competitionName,
      slug: row.competitionSlug,
      description: row.competitionDescription ?? null,
    },
    edition: {
      id: row.editionId,
      label: row.editionLabel,
      slug: row.editionSlug,
      format: normalizeFormat(row.editionFormat),
      timezone: row.editionTimezone,
      status: row.editionStatus,
      registrationOpensAt: row.registrationOpensAt ?? null,
      registrationClosesAt: row.registrationClosesAt ?? null,
      contactEmail: row.contactEmail ?? null,
      contactPhone: row.contactPhone ?? null,
    },
    entriesLockedAt: extractEntriesLockedAt(row.registrationRequirements),
    startsAt: extractTournamentStartsAt(row.registrationRequirements),
    hasRules: Boolean(row.rulesetNotes?.trim()),
  };
}

function normalizeFormat(value: string): "round_robin" | "knockout" | "hybrid" {
  if (value === "knockout" || value === "hybrid") {
    return value;
  }
  return "round_robin";
}

export async function getPublicRegistrationInfo(options: {
  competitionSlug: string;
  editionSlug: string;
  now?: Date;
}): Promise<PublicRegistrationInfo> {
  const lookup = await findPublishedEdition(
    options.competitionSlug,
    options.editionSlug,
  );
  const registrationStatus = resolveRegistrationStatus({
    opensAt: lookup.edition.registrationOpensAt,
    closesAt: lookup.edition.registrationClosesAt,
    entriesLockedAt: lookup.entriesLockedAt,
    now: options.now,
  });

  const registeredRows = await db
    .select({
      id: entries.id,
      teamId: teams.id,
      teamName: teams.name,
      contactName: teams.contactName,
      status: entries.status,
      submittedAt: entries.submittedAt,
    })
    .from(entries)
    .innerJoin(teams, eq(teams.id, entries.teamId))
    .where(
      and(
        eq(entries.editionId, lookup.edition.id),
        eq(entries.status, "approved"),
      ),
    )
    .orderBy(asc(teams.name));

  const teamIds = registeredRows.map((entry) => entry.teamId);
  const entryIds = registeredRows.map((entry) => entry.id);

  const [managersByTeam, squadCountRows] = await Promise.all([
    getTeamManagersByTeamIds(teamIds),
    entryIds.length > 0
      ? db
          .select({
            entryId: squads.entryId,
            count: sql<number>`count(${squadMembers.id})::int`,
          })
          .from(squads)
          .leftJoin(squadMembers, eq(squadMembers.squadId, squads.id))
          .where(inArray(squads.entryId, entryIds))
          .groupBy(squads.entryId)
      : Promise.resolve([]),
  ]);

  const squadCountMap = new Map(
    squadCountRows.map((row) => [row.entryId, Number(row.count ?? 0)]),
  );

  return {
    competition: lookup.competition,
    edition: {
      id: lookup.edition.id,
      label: lookup.edition.label,
      slug: lookup.edition.slug,
      format: lookup.edition.format,
      timezone: lookup.edition.timezone,
      status: lookup.edition.status,
      registration_window: {
        opens_at: lookup.edition.registrationOpensAt?.toISOString() ?? null,
        closes_at: lookup.edition.registrationClosesAt?.toISOString() ?? null,
      },
      contact_email: lookup.edition.contactEmail,
      contact_phone: lookup.edition.contactPhone,
      entries_locked_at: lookup.entriesLockedAt?.toISOString() ?? null,
      starts_at: lookup.startsAt?.toISOString() ?? null,
      has_rules: lookup.hasRules,
      registration_status: registrationStatus,
    },
    entries: registeredRows.map((entry) => {
      const managers = managersByTeam.get(entry.teamId) ?? [];
      return {
        id: entry.id,
        team_name: entry.teamName,
        status: entry.status === "approved" ? "approved" : "pending",
        submitted_at: entry.submittedAt?.toISOString() ?? null,
        manager_name: resolvePrimaryManagerName(entry.contactName, managers),
        squad_count: squadCountMap.get(entry.id) ?? 0,
      };
    }),
  };
}

function assertRegistrationOpen(status: RegistrationStatus): void {
  if (status === "open") {
    return;
  }

  if (status === "not_open_yet") {
    throw createProblem({
      type: "https://tournament.app/problems/entry/registration-not-open",
      title: "Påmeldingen har ikke åpnet",
      status: 400,
      detail: "Påmeldingen til denne utgaven er ikke åpen ennå.",
    });
  }

  if (status === "closed") {
    throw createProblem({
      type: "https://tournament.app/problems/entry/registration-closed",
      title: "Påmeldingen er stengt",
      status: 400,
      detail: "Påmeldingsfristen er utløpt for denne utgaven.",
    });
  }

  throw createProblem({
    type: "https://tournament.app/problems/entry/entries-locked",
    title: "Påmeldinger er låst",
    status: 400,
    detail:
      "Påmeldingen er låst for denne utgaven. Kontakt arrangøren hvis du trenger hjelp.",
  });
}

function createTeamNameConflictProblem(teamName: string) {
  return createProblem({
    type: "https://tournament.app/problems/team-slug-conflict",
    title: "Lagnavnet er allerede i bruk",
    status: 409,
    detail: `Et lag med navnet «${teamName}» er allerede påmeldt denne utgaven. Velg et annet lagnavn.`,
  });
}

function createPasswordRequiredProblem() {
  return createProblem({
    type: "https://tournament.app/problems/registration/password-required",
    title: "Passord kreves",
    status: 409,
    detail:
      "Det finnes allerede en konto med denne e-postadressen. Skriv inn passordet ditt for å bekrefte påmeldingen og knytte laget til kontoen din.",
    meta: {
      requires_password: true,
    },
  });
}

function createInvalidCredentialsProblem() {
  return createProblem({
    type: "https://tournament.app/problems/registration/invalid-credentials",
    title: "Feil passord",
    status: 401,
    detail:
      "Passordet stemmer ikke for denne e-postadressen. Prøv igjen, eller logg inn fra enheten du registrerte deg på dersom kontoen ble opprettet uten passord.",
    meta: {
      requires_password: true,
    },
  });
}

export async function registerPublicTeam(
  input: PublicRegistrationInput,
): Promise<PublicRegistrationResult> {
  const teamName = input.teamName.trim();
  if (teamName.length < 2 || teamName.length > 120) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Ugyldig lagnavn",
      status: 400,
      detail: "Lagnavn må være mellom 2 og 120 tegn.",
    });
  }

  const parsedEmail = emailSchema.safeParse(input.contactEmail);
  if (!parsedEmail.success) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Ugyldig e-postadresse",
      status: 400,
      detail: "Skriv inn en gyldig e-postadresse.",
    });
  }
  const normalizedEmail = parsedEmail.data.toLowerCase();

  const contactName = input.contactName?.trim() ?? "";
  if (contactName.length > 160) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Ugyldig navn",
      status: 400,
      detail: "Kontaktpersonens navn kan ikke være lengre enn 160 tegn.",
    });
  }

  const contactPhone = input.contactPhone?.trim() || null;
  if (contactPhone && contactPhone.length > 40) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Ugyldig telefonnummer",
      status: 400,
      detail: "Telefonnummeret kan ikke være lengre enn 40 tegn.",
    });
  }

  const notes = input.notes?.trim() || null;
  if (notes && notes.length > 1000) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "For lang merknad",
      status: 400,
      detail: "Merknader kan ikke være lengre enn 1000 tegn.",
    });
  }

  const lookup = await findPublishedEdition(
    input.competitionSlug,
    input.editionSlug,
  );
  const registrationStatus = resolveRegistrationStatus({
    opensAt: lookup.edition.registrationOpensAt,
    closesAt: lookup.edition.registrationClosesAt,
    entriesLockedAt: lookup.entriesLockedAt,
  });
  assertRegistrationOpen(registrationStatus);

  const baseTeamSlug = competitionsInternal.normalizeSlug(teamName);
  const editionTeamSlug = competitionsInternal.normalizeSlug(
    `${lookup.competition.slug}-${lookup.edition.slug}-${baseTeamSlug}`,
  );

  // Pre-check slug availability before creating or authenticating user accounts
  const existingTeam = await db.query.teams.findFirst({
    columns: { id: true },
    where: eq(teams.slug, editionTeamSlug),
  });
  if (existingTeam) {
    throw createTeamNameConflictProblem(teamName);
  }

  const resolvedUser = await resolveOrCreateRegistrationUser({
    authContext: input.auth,
    email: normalizedEmail,
    contactName,
    password: input.password ?? null,
    requestHeaders: input.requestHeaders,
  });

  const created = await withTransaction(async (tx) => {
    const duplicateTeam = await tx.query.teams.findFirst({
      columns: { id: true },
      where: eq(teams.slug, editionTeamSlug),
    });
    if (duplicateTeam) {
      throw createTeamNameConflictProblem(teamName);
    }

    const [team] = await tx
      .insert(teams)
      .values({
        name: teamName,
        slug: editionTeamSlug,
        contactName: contactName || input.auth?.user.name?.trim() || null,
        contactEmail: normalizedEmail,
        contactPhone,
      })
      .returning();

    if (!team) {
      throw createProblem({
        type: "https://tournament.app/problems/team-not-created",
        title: "Kunne ikke opprette lag",
        status: 500,
        detail: "Prøv igjen om et øyeblikk.",
      });
    }

    const [entry] = await tx
      .insert(entries)
      .values({
        editionId: lookup.edition.id,
        teamId: team.id,
        status: "pending",
        notes,
        submittedAt: new Date(),
      })
      .returning();

    if (!entry) {
      throw createProblem({
        type: "https://tournament.app/problems/entry-not-created",
        title: "Kunne ikke opprette påmelding",
        status: 500,
        detail: "Prøv igjen om et øyeblikk.",
      });
    }

    const [squad] = await tx
      .insert(squads)
      .values({
        entryId: entry.id,
      })
      .returning();

    if (!squad) {
      throw createProblem({
        type: "https://tournament.app/problems/squad-not-created",
        title: "Kunne ikke opprette spillertropp",
        status: 500,
        detail: "Prøv igjen om et øyeblikk.",
      });
    }

    await tx.insert(userRoles).values({
      userId: resolvedUser.userId,
      role: "team_manager",
      scopeType: "team",
      scopeId: team.id,
      grantedBy: resolvedUser.userId,
    });

    return { team, entry, squad };
  });

  await sendEntrySubmittedEmails({
    teamId: created.team.id,
    editionId: lookup.edition.id,
  });

  logger.info("public_team_registered", {
    editionId: lookup.edition.id,
    teamId: created.team.id,
    entryId: created.entry.id,
    accountCreated: resolvedUser.accountCreated,
  });

  return {
    team: {
      id: created.team.id,
      name: created.team.name,
      slug: created.team.slug,
      contact_name: created.team.contactName ?? null,
      contact_email: created.team.contactEmail ?? null,
      contact_phone: created.team.contactPhone ?? null,
    },
    entry: {
      id: created.entry.id,
      edition_id: created.entry.editionId,
      team_id: created.entry.teamId,
      status: created.entry.status,
      submitted_at: created.entry.submittedAt?.toISOString() ?? null,
    },
    squad: {
      id: created.squad.id,
      entry_id: created.squad.entryId,
      locked_at: created.squad.lockedAt?.toISOString() ?? null,
    },
    account: {
      email: resolvedUser.email,
      created: resolvedUser.accountCreated,
      authenticated: true,
      has_custom_password: resolvedUser.hasCustomPassword,
    },
    dashboard_urls: {
      squad: `/dashboard/editions/${lookup.edition.id}/teams/${created.team.id}/squad`,
      roster: `/dashboard/teams/${created.team.id}/roster`,
      dashboard: "/dashboard",
    },
  };
}

async function resolveOrCreateRegistrationUser(options: {
  authContext: AuthContext | null;
  email: string;
  contactName: string;
  password: string | null;
  requestHeaders: Headers;
}): Promise<{
  userId: string;
  email: string;
  accountCreated: boolean;
  hasCustomPassword: boolean;
}> {
  if (options.authContext) {
    return {
      userId: options.authContext.user.id,
      email: options.authContext.user.email,
      accountCreated: false,
      hasCustomPassword: true,
    };
  }

  const existingUser = await db.query.users.findFirst({
    columns: {
      id: true,
      email: true,
    },
    where: sql`lower(${users.email}) = ${options.email}`,
  });

  if (existingUser) {
    if (!options.password) {
      throw createPasswordRequiredProblem();
    }

    try {
      const signInResult = await auth.api.signInEmail({
        body: {
          email: existingUser.email,
          password: options.password,
        },
        headers: options.requestHeaders,
      });

      return {
        userId: signInResult.user.id,
        email: signInResult.user.email,
        accountCreated: false,
        hasCustomPassword: true,
      };
    } catch (error) {
      if (error instanceof APIError) {
        throw createInvalidCredentialsProblem();
      }
      throw error;
    }
  }

  if (!options.contactName) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Navn mangler",
      status: 400,
      detail: "Fyll inn navn på kontaktperson/lagleder.",
    });
  }

  const customPassword =
    typeof options.password === "string" && options.password.length > 0
      ? options.password
      : null;
  const hasCustomPassword = customPassword !== null;
  if (
    customPassword &&
    (customPassword.length < 8 || customPassword.length > 128)
  ) {
    throw createProblem({
      type: "https://tournament.app/problems/validation-error",
      title: "Ugyldig passord",
      status: 400,
      detail: "Passordet må være mellom 8 og 128 tegn.",
    });
  }

  const signupPassword =
    customPassword ?? randomBytes(24).toString("base64url");

  try {
    const signUpResult = await auth.api.signUpEmail({
      body: {
        email: options.email,
        name: options.contactName,
        password: signupPassword,
      },
      headers: options.requestHeaders,
    });

    if (!hasCustomPassword) {
      // Clear the placeholder password so the user can choose their own password
      // via POST /api/auth/set-password while their session is active.
      await db
        .update(accounts)
        .set({ password: null, updatedAt: new Date() })
        .where(
          and(
            eq(accounts.userId, signUpResult.user.id),
            eq(accounts.providerId, "credential"),
          ),
        );
    }

    return {
      userId: signUpResult.user.id,
      email: signUpResult.user.email,
      accountCreated: true,
      hasCustomPassword,
    };
  } catch (error) {
    if (error instanceof APIError) {
      const code =
        typeof error.body === "object" && error.body && "code" in error.body
          ? String(error.body.code)
          : "";
      if (code.includes("USER_ALREADY_EXISTS") || error.statusCode === 422) {
        throw createPasswordRequiredProblem();
      }
    }
    throw error;
  }
}
