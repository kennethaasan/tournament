import { NextResponse } from "next/server";
import { env } from "@/env";
import { createProblem } from "@/lib/errors/problem";
import { getPublicCompetitionOverview } from "@/modules/public/competition-service";
import { createApiHandler } from "@/server/api/handler";
import { applyRateLimit, rateLimiters } from "@/server/api/rate-limit";

type RouteParams = {
  competitionSlug: string;
};

export const GET = createApiHandler<RouteParams>(
  async ({ request, params }) => {
    if (env.NODE_ENV !== "test") {
      const rateLimitResponse = applyRateLimit(request, rateLimiters.public);
      if (rateLimitResponse) {
        return rateLimitResponse;
      }
    }

    const competitionSlug = Array.isArray(params.competitionSlug)
      ? params.competitionSlug[0]
      : params.competitionSlug;

    if (!competitionSlug) {
      throw createProblem({
        type: "https://httpstatuses.com/400",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Konkurranse-slug må oppgis.",
      });
    }

    const overview = await getPublicCompetitionOverview(competitionSlug);
    const response = NextResponse.json(overview, { status: 200 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
