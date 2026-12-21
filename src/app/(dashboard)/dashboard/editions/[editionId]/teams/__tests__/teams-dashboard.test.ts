import { describe, expect, test } from "vitest";
import type { EntryReview } from "@/lib/api/entries-client";
import { buildTeamsCsv } from "../teams-dashboard";

describe("buildTeamsCsv", () => {
  test("exports UTF-8 BOM CSV with manager details, player counts, and formula neutralization", () => {
    const items: EntryReview[] = [
      {
        entry: {
          id: "entry-1",
          team_id: "team-1",
          edition_id: "ed-1",
          status: "approved",
          notes: "=SUM(A1:A2)",
          submitted_at: "2026-12-01T12:00:00.000Z",
        },
        team: {
          id: "team-1",
          name: "Trondheim Nord",
          slug: "trondheim-nord",
          contact_name: "Ola Nordmann",
          contact_email: "ola@example.no",
          contact_phone: "+47 900 11 222",
          managers: [
            { name: "Ola Nordmann", email: "ola@example.no" },
            { name: "Kari Nordmann", email: "kari@example.no" },
          ],
        },
        squad_count: 7,
      },
    ];

    const csv = buildTeamsCsv(items);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(
      "Lagnavn,Status,Lagleder,E-post,Telefon,Antall spillere,Påmeldt,Notat",
    );
    expect(csv).toContain("Trondheim Nord,Godkjent");
    expect(csv).toContain('"Ola Nordmann, Kari Nordmann"');
    expect(csv).toContain("ola@example.no");
    expect(csv).toContain("'+47 900 11 222");
    expect(csv).toContain(",7,");
    expect(csv).toContain("'=SUM(A1:A2)");
  });
});
