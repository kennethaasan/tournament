"use client";

import { useQuery } from "@tanstack/react-query";
import { Calendar, ExternalLink, Trophy } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { apiClient, unwrapResponse } from "@/lib/api/client";
import { cn } from "@/lib/utils/cn";
import { translateEditionStatus } from "@/lib/utils/translations";
import { BrandMark } from "@/ui/components/brand-mark";
import type { NavSection } from "@/ui/components/navigation-data";

type DashboardSidebarProps = {
  sections: NavSection[];
};

type SidebarLinkItem = {
  label: string;
  path: string;
  external?: boolean;
};

export type SidebarContextData = {
  competition?: { id: string; name: string; slug: string };
  edition?: {
    id: string;
    label: string;
    slug: string;
    status: string;
    format: string;
    competition_id: string;
    competition_name: string;
    competition_slug: string;
  };
};

export function useDashboardContext() {
  const params = useParams();
  const competitionId = params.competitionId as string | undefined;
  const editionId = params.editionId as string | undefined;

  const query = useQuery({
    queryKey: ["sidebar-context", competitionId, editionId],
    queryFn: async () => {
      const result: SidebarContextData = {};
      if (editionId) {
        const { data, error, response } = await apiClient.GET(
          "/api/editions/{edition_id}",
          {
            params: { path: { edition_id: editionId } },
          },
        );
        const editionData = unwrapResponse({ data, error, response }) as {
          edition: SidebarContextData["edition"];
        };
        result.edition = editionData.edition;
        if (editionData.edition) {
          result.competition = {
            id: editionData.edition.competition_id,
            name: editionData.edition.competition_name,
            slug: editionData.edition.competition_slug,
          };
        }
      }

      if (!result.competition && competitionId) {
        const { data, error, response } = await apiClient.GET(
          "/api/competitions/{competition_id}",
          {
            params: { path: { competition_id: competitionId } },
          },
        );
        const competition = unwrapResponse({ data, error, response }) as {
          id: string;
          name: string;
          slug: string;
        };
        result.competition = competition;
      }
      return result;
    },
    enabled: Boolean(competitionId || editionId),
  });

  const context = query.data;
  const effectiveCompetitionId = context?.competition?.id;
  const competitionSlug = context?.competition?.slug;

  const competitionLinks: SidebarLinkItem[] = effectiveCompetitionId
    ? [
        {
          label: "Oversikt",
          path: `/dashboard/competitions/${effectiveCompetitionId}`,
        },
        {
          label: "Arenaer",
          path: `/dashboard/competitions/${effectiveCompetitionId}/venues`,
        },
        {
          label: "Ny utgave",
          path: `/dashboard/competitions/${effectiveCompetitionId}/editions/new`,
        },
        ...(competitionSlug
          ? [
              {
                label: "Offentlig side",
                path: `/competitions/${competitionSlug}`,
                external: true,
              },
            ]
          : []),
      ]
    : [];

  const editionLinks: SidebarLinkItem[] =
    editionId && context?.edition
      ? [
          { label: "Oversikt", path: `/dashboard/editions/${editionId}` },
          {
            label: "Kampoppsett",
            path: `/dashboard/editions/${editionId}/schedule`,
          },
          {
            label: "Lag og tropp",
            path: `/dashboard/editions/${editionId}/teams`,
          },
          {
            label: "Kamp-administrasjon",
            path: `/dashboard/editions/${editionId}/results`,
          },
          {
            label: "Hendelser",
            path: `/dashboard/editions/${editionId}/events`,
          },
          {
            label: "Scoreboard-innstillinger",
            path: `/dashboard/editions/${editionId}/scoreboard`,
          },
          {
            label: "Offentlig påmelding",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/register`,
            external: true,
          },
          {
            label: "Offentlig reglement",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/rules`,
            external: true,
          },
          {
            label: "Offentlig scoreboard",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/scoreboard`,
            external: true,
          },
        ]
      : [];

  return {
    context,
    editionId,
    effectiveCompetitionId,
    competitionLinks,
    editionLinks,
  };
}

type DashboardNavContentProps = {
  sections: NavSection[];
  onNavigate?: () => void;
};

export function DashboardNavContent({
  sections,
  onNavigate,
}: DashboardNavContentProps) {
  const pathname = usePathname();
  const {
    context,
    editionId,
    effectiveCompetitionId,
    competitionLinks,
    editionLinks,
  } = useDashboardContext();

  const hasContext = Boolean(context?.competition || context?.edition);

  return (
    <div className="space-y-6">
      {hasContext && context ? (
        <div className="space-y-3 border-b border-border pb-5">
          <p className="px-2 text-xs font-semibold text-muted-foreground">
            Aktiv kontekst
          </p>
          <div className="space-y-2.5">
            {context.competition ? (
              <div className="space-y-1.5">
                <Link
                  href={`/dashboard/competitions/${context.competition.id}`}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors duration-150",
                    pathname ===
                      `/dashboard/competitions/${context.competition.id}`
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Trophy
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {context.competition.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Konkurranse
                    </div>
                  </div>
                </Link>

                {competitionLinks.length > 0 ? (
                  <nav
                    aria-label="Konkurransenavigasjon"
                    className="ml-4 space-y-0.5 border-l border-border pl-3"
                  >
                    {competitionLinks.map((item) => {
                      const isActive =
                        !item.external &&
                        (item.path ===
                        `/dashboard/competitions/${effectiveCompetitionId}`
                          ? pathname === item.path
                          : pathname.startsWith(item.path));
                      return (
                        <Link
                          key={item.path}
                          href={item.path as Route}
                          onClick={onNavigate}
                          target={item.external ? "_blank" : undefined}
                          rel={
                            item.external ? "noopener noreferrer" : undefined
                          }
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150",
                            isActive
                              ? "bg-accent text-accent-foreground"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <span>{item.label}</span>
                          {item.external ? (
                            <ExternalLink
                              className="h-3.5 w-3.5 shrink-0 opacity-70"
                              aria-hidden="true"
                            />
                          ) : null}
                        </Link>
                      );
                    })}
                  </nav>
                ) : null}
              </div>
            ) : null}

            {context.edition ? (
              <div className="space-y-1.5 pt-1">
                <Link
                  href={`/dashboard/editions/${context.edition.id}`}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors duration-150",
                    pathname === `/dashboard/editions/${context.edition.id}`
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Calendar
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {context.edition.label}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>Utgave</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {translateEditionStatus(context.edition.status)}
                      </span>
                    </div>
                  </div>
                </Link>

                <nav
                  aria-label="Utgavenavigasjon"
                  className="ml-4 space-y-0.5 border-l border-border pl-3"
                >
                  {editionLinks.map((item) => {
                    const isActive =
                      !item.external &&
                      (item.path === `/dashboard/editions/${editionId}`
                        ? pathname === item.path
                        : pathname.startsWith(item.path));
                    return (
                      <Link
                        key={item.path}
                        href={item.path as Route}
                        onClick={onNavigate}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noopener noreferrer" : undefined}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-150",
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <span>{item.label}</span>
                        {item.external ? (
                          <ExternalLink
                            className="h-3.5 w-3.5 shrink-0 opacity-70"
                            aria-hidden="true"
                          />
                        ) : null}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="space-y-5">
        {sections.map((section) => (
          <div key={section.label} className="space-y-1">
            <p className="px-2 text-xs font-semibold text-muted-foreground">
              {section.label}
            </p>
            <nav aria-label={section.label} className="space-y-0.5">
              {section.links.map((link) => {
                const isActive =
                  link.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname === link.href ||
                      pathname.startsWith(`${link.href}/`);

                return (
                  <Link
                    key={link.href}
                    href={link.href as Route}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "block rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                      isActive
                        ? "bg-accent font-semibold text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSidebar({ sections }: DashboardSidebarProps) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-border bg-card/70 lg:block">
      <div className="sticky top-0 flex h-dvh flex-col">
        <div className="flex h-14 shrink-0 items-center border-b border-border px-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground transition-opacity duration-150 hover:opacity-90"
          >
            <BrandMark className="h-6 w-6 text-primary" />
            <span>Turneringsadmin</span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <DashboardNavContent sections={sections} />
        </div>
      </div>
    </aside>
  );
}
