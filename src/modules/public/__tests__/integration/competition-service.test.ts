import { beforeEach, describe, expect, test } from "vitest";
import {
  createEdition,
  updateCompetition,
} from "@/modules/competitions/service";
import { updateEditionScoreboardSettings } from "@/modules/editions/service";
import {
  getPublicCompetitionOverview,
  getPublicEditionRules,
} from "@/modules/public/competition-service";
import { db } from "@/server/db/client";
import {
  competitions,
  editionSettings,
  editions,
  entries,
  teams,
} from "@/server/db/schema";
import {
  createTestCompetition,
  createTestEdition,
  createTestEditionSettings,
  createTestEntry,
  createTestTeam,
} from "@/test/factories";

const COMPETITION_ID = "00000000-0000-0000-0000-000000009101";
const EDITION_2026_ID = "00000000-0000-0000-0000-000000009102";
const EDITION_2025_ID = "00000000-0000-0000-0000-000000009103";
const EDITION_DRAFT_ID = "00000000-0000-0000-0000-000000009104";

beforeEach(async () => {
  await db.delete(entries);
  await db.delete(teams);
  await db.delete(editionSettings);
  await db.delete(editions);
  await db.delete(competitions);

  await db.insert(competitions).values(
    createTestCompetition({
      id: COMPETITION_ID,
      name: "Vanvikan Julecup",
      slug: "vanvikan-julecup",
      description: "## Historikk\n\n- 2013: Team Fjeldvær",
    }),
  );

  await db.insert(editions).values([
    createTestEdition(COMPETITION_ID, {
      id: EDITION_2026_ID,
      label: "Vanvikan Julecup 2026",
      slug: "2026",
      format: "hybrid",
      status: "published",
      registrationOpensAt: new Date(Date.now() - 3600_000),
      registrationClosesAt: new Date(Date.now() + 3600_000 * 24),
    }),
    createTestEdition(COMPETITION_ID, {
      id: EDITION_2025_ID,
      label: "Vanvikan Julecup 2025",
      slug: "2025",
      format: "hybrid",
      status: "archived",
      registrationOpensAt: new Date("2025-10-31T00:00:00.000Z"),
      registrationClosesAt: new Date("2025-12-30T00:00:00.000Z"),
    }),
    createTestEdition(COMPETITION_ID, {
      id: EDITION_DRAFT_ID,
      label: "Utkast 2027",
      slug: "2027",
      format: "hybrid",
      status: "draft",
    }),
  ]);

  await db.insert(editionSettings).values([
    createTestEditionSettings(EDITION_2026_ID, {
      registrationRequirements: {
        entries_locked_at: null,
        tournament_starts_at: "2026-12-30T09:00:00.000Z",
      },
      rulesetNotes: "# Reglement\n\nAlle kamper er 1 x 12 min.",
    }),
    createTestEditionSettings(EDITION_2025_ID, {
      registrationRequirements: {
        entries_locked_at: null,
        tournament_starts_at: "2025-12-30T09:00:00.000Z",
      },
      rulesetNotes: null,
    }),
    createTestEditionSettings(EDITION_DRAFT_ID, {
      rulesetNotes: "Draft rules",
    }),
  ]);

  const team1 = createTestTeam({ name: "Lag 1", slug: "lag-1" });
  const team2 = createTestTeam({ name: "Lag 2", slug: "lag-2" });
  await db.insert(teams).values([team1, team2]);
  await db
    .insert(entries)
    .values([
      createTestEntry(EDITION_2025_ID, team1.id, { status: "approved" }),
      createTestEntry(EDITION_2025_ID, team2.id, { status: "pending" }),
    ]);
});

describe("public competition overview and edition rules", () => {
  test("returns published and archived editions (excluding drafts) ordered newest-first with counts and rules flags", async () => {
    const overview = await getPublicCompetitionOverview("vanvikan-julecup");

    expect(overview.competition.name).toBe("Vanvikan Julecup");
    expect(overview.competition.description).toContain("Team Fjeldvær");
    expect(overview.editions).toHaveLength(2);
    expect(overview.editions[0]).toMatchObject({
      slug: "2026",
      status: "published",
      has_rules: true,
      registration_status: "open",
      starts_at: "2026-12-30T09:00:00.000Z",
      approved_team_count: 0,
    });
    expect(overview.editions[1]).toMatchObject({
      slug: "2025",
      status: "archived",
      has_rules: false,
      registration_status: "closed",
      approved_team_count: 1,
    });
  });

  test("returns ruleset Markdown for published editions and 404 for drafts", async () => {
    const rules = await getPublicEditionRules({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
    });

    expect(rules.edition.label).toBe("Vanvikan Julecup 2026");
    expect(rules.ruleset_notes).toContain("1 x 12 min");

    await expect(
      getPublicEditionRules({
        competitionSlug: "vanvikan-julecup",
        editionSlug: "2027",
      }),
    ).rejects.toMatchObject({
      problem: { status: 404 },
    });
  });

  test("updates competition Markdown description, edition ruleset_notes, and inherits ruleset for new editions", async () => {
    await updateCompetition({
      competitionId: COMPETITION_ID,
      description: "## Oppdatert historikk\n\n- 2024: Vinnerlag",
    });

    await updateEditionScoreboardSettings({
      editionId: EDITION_2026_ID,
      rulesetNotes: "## Nye regler 2026\n\n1. Fair play",
    });

    const created = await createEdition({
      competitionId: COMPETITION_ID,
      label: "Vanvikan Julecup 2028",
      slug: "2028",
      format: "hybrid",
      registrationWindow: {
        opensAt: new Date("2028-11-01T00:00:00.000Z"),
        closesAt: new Date("2028-12-22T23:59:00.000Z"),
      },
    });

    const overview = await getPublicCompetitionOverview("vanvikan-julecup");
    expect(overview.competition.description).toContain("Oppdatert historikk");

    const updatedRules = await getPublicEditionRules({
      competitionSlug: "vanvikan-julecup",
      editionSlug: "2026",
    });
    expect(updatedRules.ruleset_notes).toContain("Nye regler 2026");
    expect(created.editionSettings.rulesetNotes).toBeTruthy();
  });
});
