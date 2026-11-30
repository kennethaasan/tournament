import { apiClient, unwrapResponse } from "@/lib/api/client";
import type { components } from "@/lib/api/generated/openapi";

export type PublicRegistrationInfo =
  components["schemas"]["PublicRegistrationInfoResponse"];
export type PublicRegistrationRequest =
  components["schemas"]["PublicRegistrationRequest"];
export type PublicRegistrationResponse =
  components["schemas"]["PublicRegistrationResponse"];

export async function submitPublicRegistration(
  competitionSlug: string,
  editionSlug: string,
  body: PublicRegistrationRequest,
): Promise<PublicRegistrationResponse> {
  const { data, error, response } = await apiClient.POST(
    "/api/public/competitions/{competition_slug}/editions/{edition_slug}/register",
    {
      params: {
        path: {
          competition_slug: competitionSlug,
          edition_slug: editionSlug,
        },
      },
      body,
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function setAccountPassword(
  newPassword: string,
): Promise<components["schemas"]["SetPasswordResponse"]> {
  const { data, error, response } = await apiClient.POST(
    "/api/auth/set-password",
    {
      body: {
        new_password: newPassword,
      },
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}
