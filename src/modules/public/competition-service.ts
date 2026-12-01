import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { components } from "@/lib/api/generated/openapi";
import { createProblem } from "@/lib/errors/problem";
import { resolveRegistrationStatus } from "@/modules/public/registration-service";
import { db } from "@/server/db/client";
import {
  competitions,
  editionSettings,
  editions,
  entries,
} from "@/server/db/schema";

export type PublicCompetitionOverview =
  components["schemas"]["PublicCompetitionOverviewResponse"];
export type PublicCompetitionEditionSummary =
  components["schemas"]["PublicCompetitionEditionSummary"];
export type PublicEditionRules =
  components["schemas"]["PublicEditionRulesResponse"];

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

function normalizeFormat(value: string): "round_robin" | "knockout" | "hybrid" {
  if (value === "knockout" || value === "hybrid") {
    return value;
  }
  return "round_robin";
}

function mapEditionSummary(
  row: {
    id: string;
    label: string;
    slug: string;
    format: string;
    timezone: string;
    status: "draft" | "published" | "archived";
    registrationOpensAt: Date | null;
    registrationClosesAt: Date | null;
    contactEmail: string | null;
    contactPhone: string | null;
    registrationRequirements: unknown;
    rulesetNotes: string | null;
  },
  approvedTeamCount: number,
  now: Date,
): PublicCompetitionEditionSummary {
  const entriesLockedAt = extractEntriesLockedAt(row.registrationRequirements);
  const startsAt = extractTournamentStartsAt(row.registrationRequirements);
  const registrationStatus =
    row.status === "archived"
      ? "closed"
      : resolveRegistrationStatus({
          opensAt: row.registrationOpensAt,
          closesAt: row.registrationClosesAt,
          entriesLockedAt,
          now,
        });

  return {
    id: row.id,
    label: row.label,
    slug: row.slug,
    format: normalizeFormat(row.format),
    timezone: row.timezone,
    status: row.status === "archived" ? "archived" : "published",
    starts_at: startsAt?.toISOString() ?? null,
    registration_window: {
      opens_at: row.registrationOpensAt?.toISOString() ?? null,
      closes_at: row.registrationClosesAt?.toISOString() ?? null,
    },
    registration_status: registrationStatus,
    has_rules: Boolean(row.rulesetNotes?.trim()),
    approved_team_count: approvedTeamCount,
    contact_email: row.contactEmail ?? null,
    contact_phone: row.contactPhone ?? null,
  };
}

export async function getPublicCompetitionOverview(
  competitionSlug: string,
  now: Date = new Date(),
): Promise<PublicCompetitionOverview> {
  const normalizedSlug = competitionSlug.trim().toLowerCase();

  const competition = await db.query.competitions.findFirst({
    where: and(
      eq(competitions.slug, normalizedSlug),
      isNull(competitions.archivedAt),
    ),
  });

  if (!competition) {
    throw createProblem({
      type: "https://tournament.app/problems/competition-not-found",
      title: "Konkurransen ble ikke funnet",
      status: 404,
      detail: "Konkurransen finnes ikke eller er arkivert.",
    });
  }

  const editionRows = await db
    .select({
      id: editions.id,
      label: editions.label,
      slug: editions.slug,
      format: editions.format,
      timezone: editions.timezone,
      status: editions.status,
      registrationOpensAt: editions.registrationOpensAt,
      registrationClosesAt: editions.registrationClosesAt,
      contactEmail: editions.contactEmail,
      contactPhone: editions.contactPhone,
      createdAt: editions.createdAt,
      registrationRequirements: editionSettings.registrationRequirements,
      rulesetNotes: editionSettings.rulesetNotes,
    })
    .from(editions)
    .leftJoin(editionSettings, eq(editionSettings.editionId, editions.id))
    .where(
      and(
        eq(editions.competitionId, competition.id),
        inArray(editions.status, ["published", "archived"]),
      ),
    )
    .orderBy(desc(editions.createdAt));

  const editionIds = editionRows.map((row) => row.id);
  const teamCountMap = new Map<string, number>();

  if (editionIds.length > 0) {
    const countRows = await db
      .select({
        editionId: entries.editionId,
        count: sql<number>`count(*)::int`,
      })
      .from(entries)
      .where(
        and(
          inArray(entries.editionId, editionIds),
          eq(entries.status, "approved"),
        ),
      )
      .groupBy(entries.editionId);

    for (const row of countRows) {
      teamCountMap.set(row.editionId, Number(row.count) || 0);
    }
  }

  const summaries = editionRows
    .map((row) => ({
      summary: mapEditionSummary(row, teamCountMap.get(row.id) ?? 0, now),
      sortTime:
        extractTournamentStartsAt(row.registrationRequirements)?.getTime() ??
        row.registrationClosesAt?.getTime() ??
        row.createdAt.getTime(),
    }))
    .sort((a, b) => b.sortTime - a.sortTime)
    .map((item) => item.summary);

  return {
    competition: {
      id: competition.id,
      name: competition.name,
      slug: competition.slug,
      description: competition.description ?? null,
      default_timezone: competition.defaultTimezone,
      primary_color: competition.primaryColor ?? null,
      secondary_color: competition.secondaryColor ?? null,
    },
    editions: summaries,
  };
}

export async function getPublicEditionRules(options: {
  competitionSlug: string;
  editionSlug: string;
  now?: Date;
}): Promise<PublicEditionRules> {
  const normalizedCompetitionSlug = options.competitionSlug
    .trim()
    .toLowerCase();
  const normalizedEditionSlug = options.editionSlug.trim().toLowerCase();
  const now = options.now ?? new Date();

  const rows = await db
    .select({
      competitionId: competitions.id,
      competitionName: competitions.name,
      competitionSlug: competitions.slug,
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
        inArray(editions.status, ["published", "archived"]),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw createProblem({
      type: "https://tournament.app/problems/edition-not-found",
      title: "Utgaven ble ikke funnet",
      status: 404,
      detail: "Utgaven finnes ikke eller er ikke publisert.",
    });
  }

  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(entries)
    .where(
      and(eq(entries.editionId, row.editionId), eq(entries.status, "approved")),
    );
  const approvedTeamCount = Number(countRows[0]?.count) || 0;

  return {
    competition: {
      id: row.competitionId,
      name: row.competitionName,
      slug: row.competitionSlug,
    },
    edition: mapEditionSummary(
      {
        id: row.editionId,
        label: row.editionLabel,
        slug: row.editionSlug,
        format: row.editionFormat,
        timezone: row.editionTimezone,
        status: row.editionStatus,
        registrationOpensAt: row.registrationOpensAt,
        registrationClosesAt: row.registrationClosesAt,
        contactEmail: row.contactEmail,
        contactPhone: row.contactPhone,
        registrationRequirements: row.registrationRequirements,
        rulesetNotes: row.rulesetNotes,
      },
      approvedTeamCount,
      now,
    ),
    ruleset_notes: row.rulesetNotes ?? null,
  };
}
