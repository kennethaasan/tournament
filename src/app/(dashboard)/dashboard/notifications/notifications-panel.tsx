"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  fetchNotifications,
  notificationsQueryKey,
} from "@/lib/api/notifications-client";
import { Badge } from "@/ui/components/badge";

type TeamManagerChangePayload = {
  kind: "team_manager_change";
  title?: string;
  summary?: string;
  team_id?: string;
  team_name?: string;
  edition_id?: string;
  edition_label?: string;
  competition_name?: string;
  actor_name?: string | null;
  actor_email?: string;
  during_locked_tournament?: boolean;
};

function isTeamManagerChangePayload(
  payload: unknown,
): payload is TeamManagerChangePayload {
  return (
    Boolean(payload) &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    (payload as Record<string, unknown>).kind === "team_manager_change"
  );
}

export function NotificationsPanel() {
  const notificationsQuery = useQuery({
    queryKey: notificationsQueryKey(),
    queryFn: ({ signal }) => fetchNotifications({ signal }),
  });

  const items = notificationsQuery.data ?? [];
  const error =
    notificationsQuery.error instanceof Error
      ? notificationsQuery.error.message
      : null;

  return (
    <section className="rounded-2xl border border-border bg-card p-8 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground">Varsler</h2>
          <p className="text-sm text-muted-foreground">
            Oversikt over systemvarsler, påmeldinger og lagleder-endringer.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void notificationsQuery.refetch();
          }}
          className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-foreground shadow-sm hover:bg-card/60"
          disabled={notificationsQuery.isFetching}
        >
          Oppdater
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {notificationsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Laster varsler …</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Du har ingen varsler enda. Systemhendelser dukker opp her.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((notification) => {
            const formattedDate = notification.created_at
              ? new Date(notification.created_at).toLocaleString("no-NB")
              : "";

            if (isTeamManagerChangePayload(notification.payload)) {
              const p = notification.payload;
              const squadHref =
                p.edition_id && p.team_id
                  ? `/dashboard/editions/${p.edition_id}/teams/${p.team_id}/squad`
                  : null;
              return (
                <li
                  key={notification.id}
                  className={
                    p.during_locked_tournament
                      ? "rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-foreground"
                      : "rounded-lg border border-border px-4 py-3 text-sm text-foreground"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {p.title ?? "Lagleder gjorde endring"}
                      </span>
                      {p.during_locked_tournament ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        >
                          Under turnering
                        </Badge>
                      ) : null}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formattedDate}
                    </span>
                  </div>
                  {p.summary ? (
                    <p className="mt-1.5 text-sm text-foreground">
                      {p.summary}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {p.team_name ? (
                      <span>
                        Lag:{" "}
                        <strong className="text-foreground">
                          {p.team_name}
                        </strong>
                      </span>
                    ) : null}
                    {p.edition_label ? (
                      <span>
                        Utgave:{" "}
                        <strong className="text-foreground">
                          {p.edition_label}
                        </strong>
                      </span>
                    ) : null}
                    {p.actor_email ? (
                      <span>
                        Utført av:{" "}
                        {p.actor_name
                          ? `${p.actor_name} (${p.actor_email})`
                          : p.actor_email}
                      </span>
                    ) : null}
                    {squadHref ? (
                      <Link
                        /* biome-ignore lint/suspicious/noExplicitAny: dynamic dashboard route */
                        href={squadHref as any}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Åpne tropp →
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            }

            return (
              <li
                key={notification.id}
                className="rounded-lg border border-border px-4 py-3 text-sm text-foreground"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{notification.type}</span>
                  <span className="text-xs text-muted-foreground">
                    {formattedDate}
                  </span>
                </div>
                <pre className="mt-2 rounded bg-card/60 p-2 text-xs text-muted-foreground">
                  {JSON.stringify(notification.payload, null, 2)}
                </pre>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
