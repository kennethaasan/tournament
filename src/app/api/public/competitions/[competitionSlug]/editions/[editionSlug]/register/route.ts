import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/env";
import { createProblem } from "@/lib/errors/problem";
import { registerPublicTeam } from "@/modules/public/registration-service";
import { createApiHandler } from "@/server/api/handler";
import { applyRateLimit, rateLimiters } from "@/server/api/rate-limit";

type RouteParams = {
  competitionSlug: string;
  editionSlug: string;
};

const requestSchema = z.object({
  team_name: z.string(),
  contact_name: z.string().nullable().optional(),
  contact_email: z.string(),
  contact_phone: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  password: z.string().nullable().optional(),
});

export const POST = createApiHandler<RouteParams>(
  async ({ request, params, auth }) => {
    if (env.NODE_ENV !== "test") {
      const rateLimitResponse = applyRateLimit(request, rateLimiters.auth);
      if (rateLimitResponse) {
        return rateLimitResponse;
      }
    }

    const competitionSlug = Array.isArray(params.competitionSlug)
      ? params.competitionSlug[0]
      : params.competitionSlug;
    const editionSlug = Array.isArray(params.editionSlug)
      ? params.editionSlug[0]
      : params.editionSlug;

    if (!competitionSlug || !editionSlug) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Konkurranse- og utgave-slug må oppgis.",
      });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw createProblem({
        type: "https://tournament.app/problems/invalid-json",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Forespørselen inneholdt ugyldig JSON.",
      });
    }

    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw createProblem({
        type: "https://tournament.app/problems/validation-error",
        title: "Manglende eller ugyldige felter",
        status: 400,
        detail: "Sjekk at lagnavn og e-post er fylt ut riktig.",
      });
    }

    const result = await registerPublicTeam({
      competitionSlug,
      editionSlug,
      teamName: parsed.data.team_name,
      contactName: parsed.data.contact_name ?? null,
      contactEmail: parsed.data.contact_email,
      contactPhone: parsed.data.contact_phone ?? null,
      notes: parsed.data.notes ?? null,
      password: parsed.data.password ?? null,
      auth,
      requestHeaders: request.headers,
    });

    return NextResponse.json(result, { status: 201 });
  },
);
