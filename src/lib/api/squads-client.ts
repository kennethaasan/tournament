import { apiClient, unwrapResponse } from "@/lib/api/client";
import type { components } from "@/lib/api/generated/openapi";

type RequestOptions = {
  signal?: AbortSignal;
};

export type Squad = components["schemas"]["Squad"];
export type SquadMember = components["schemas"]["SquadMember"];
export type SquadMembersPayload =
  components["schemas"]["SquadMemberListResponse"];
export type ImportSquadMembersRequest =
  components["schemas"]["ImportSquadMembersRequest"];
export type ImportSquadMembersResponse =
  components["schemas"]["ImportSquadMembersResponse"];
export type TeamEditPolicy = components["schemas"]["TeamEditPolicy"];

export const entrySquadQueryKey = (entryId: string) =>
  ["entry", entryId, "squad"] as const;

export const squadMembersQueryKey = (squadId: string) =>
  ["squad", squadId, "members"] as const;

export async function ensureEntrySquad(
  entryId: string,
  options: RequestOptions = {},
): Promise<Squad> {
  const { data, error, response } = await apiClient.PUT(
    "/api/entries/{entry_id}/squads",
    {
      params: {
        path: {
          entry_id: entryId,
        },
      },
      body: {},
      signal: options.signal,
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function setEntrySquadLock(
  entryId: string,
  lock: boolean,
): Promise<Squad> {
  const { data, error, response } = await apiClient.PUT(
    "/api/entries/{entry_id}/squads",
    {
      params: {
        path: {
          entry_id: entryId,
        },
      },
      body: { lock },
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function fetchSquadDetails(
  squadId: string,
  options: RequestOptions = {},
): Promise<SquadMembersPayload> {
  const { data, error, response } = await apiClient.GET(
    "/api/squads/{squad_id}/members",
    {
      params: {
        path: {
          squad_id: squadId,
        },
      },
      signal: options.signal,
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function fetchSquadMembers(
  squadId: string,
  options: RequestOptions = {},
): Promise<SquadMember[]> {
  const payload = await fetchSquadDetails(squadId, options);
  return payload.members ?? [];
}

export async function addSquadMember(
  squadId: string,
  payload: {
    membership_id?: string;
    team_id?: string;
    person?: {
      first_name: string;
      last_name: string;
      preferred_name?: string | null;
      birth_date?: string | null;
      country?: string | null;
    };
    jersey_number?: number | null;
    position?: string | null;
  },
): Promise<SquadMember> {
  const { data, error, response } = await apiClient.POST(
    "/api/squads/{squad_id}/members",
    {
      params: { path: { squad_id: squadId } },
      /* biome-ignore lint/suspicious/noExplicitAny: complex union type in openapi generated types */
      body: payload as any,
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function importSquadMembers(
  squadId: string,
  payload: ImportSquadMembersRequest,
): Promise<ImportSquadMembersResponse> {
  const { data, error, response } = await apiClient.POST(
    "/api/squads/{squad_id}/members/import",
    {
      params: { path: { squad_id: squadId } },
      body: payload,
      credentials: "include",
    },
  );

  return unwrapResponse({ data, error, response });
}

export async function updateSquadMember(
  squadId: string,
  memberId: string,
  payload: { jersey_number?: number | null; position?: string | null },
): Promise<SquadMember> {
  const { data, error, response } =
    await /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
    (apiClient as any).PATCH("/api/squads/{squad_id}/members/{member_id}", {
      params: { path: { squad_id: squadId, member_id: memberId } },
      body: payload,
      credentials: "include",
    });

  return unwrapResponse({ data, error, response });
}

export async function removeSquadMember(
  squadId: string,
  memberId: string,
): Promise<void> {
  const { error, response } =
    await /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
    (apiClient as any).DELETE("/api/squads/{squad_id}/members/{member_id}", {
      params: { path: { squad_id: squadId, member_id: memberId } },
      credentials: "include",
    });

  if (error) {
    unwrapResponse({
      /* biome-ignore lint/suspicious/noExplicitAny: response has no body */
      data: undefined as any,
      error,
      response,
    });
  }
}
