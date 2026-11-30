import { NextResponse } from "next/server";
import { env } from "@/env";
import { createProblem } from "@/lib/errors/problem";
import { getPublicRegistrationInfo } from "@/modules/public/registration-service";
import { createApiHandler } from "@/server/api/handler";
import { applyRateLimit, rateLimiters } from "@/server/api/rate-limit";

type RouteParams = {
  competitionSlug: string;
  editionSlug: string;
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

    const info = await getPublicRegistrationInfo({
      competitionSlug,
      editionSlug,
    });

    const response = NextResponse.json(info, { status: 200 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
