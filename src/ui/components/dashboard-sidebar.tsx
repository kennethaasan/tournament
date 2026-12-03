"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CalendarRange,
  ClipboardList,
  ExternalLink,
  Home,
  LayoutDashboard,
  type LucideIcon,
  MailPlus,
  MapPin,
  Monitor,
  PlusCircle,
  ScrollText,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { apiClient, unwrapResponse } from "@/lib/api/client";
import { cn } from "@/lib/utils/cn";
import { translateEditionStatus } from "@/lib/utils/translations";
import { BrandMark } from "@/ui/components/brand-mark";
import type { NavSection } from "@/ui/components/navigation-data";

export type SidebarUserInfo = {
  name?: string | null;
  email: string;
  roleLabel: string;
};

type DashboardSidebarProps = {
  sections: NavSection[];
  user?: SidebarUserInfo;
};

type SidebarLinkItem = {
  label: string;
  path: string;
  icon: LucideIcon;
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

const GLOBAL_LINK_ICONS: Record<string, LucideIcon> = {
  "/dashboard": Home,
  "/dashboard/notifications": Bell,
  "/dashboard/invitations": MailPlus,
  "/dashboard/competitions": Trophy,
  "/dashboard/admin/overview": ShieldCheck,
  "/dashboard/admin/audit": ScrollText,
  "/dashboard/competitions/new": PlusCircle,
  "/hjelp": BookOpen,
};

function resolveGlobalIcon(href: string): LucideIcon {
  return GLOBAL_LINK_ICONS[href] ?? LayoutDashboard;
}

function resolveUserInitials(user: SidebarUserInfo): string {
  const source = user.name?.trim() || user.email.trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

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
          icon: LayoutDashboard,
        },
        {
          label: "Arenaer",
          path: `/dashboard/competitions/${effectiveCompetitionId}/venues`,
          icon: MapPin,
        },
        {
          label: "Ny utgave",
          path: `/dashboard/competitions/${effectiveCompetitionId}/editions/new`,
          icon: PlusCircle,
        },
      ]
    : [];

  const competitionPublicLinks: SidebarLinkItem[] = competitionSlug
    ? [
        {
          label: "Offentlig side",
          path: `/competitions/${competitionSlug}`,
          icon: ExternalLink,
          external: true,
        },
      ]
    : [];

  const editionLinks: SidebarLinkItem[] =
    editionId && context?.edition
      ? [
          {
            label: "Oversikt",
            path: `/dashboard/editions/${editionId}`,
            icon: LayoutDashboard,
          },
          {
            label: "Kampoppsett",
            path: `/dashboard/editions/${editionId}/schedule`,
            icon: CalendarRange,
          },
          {
            label: "Lag og tropp",
            path: `/dashboard/editions/${editionId}/teams`,
            icon: Users,
          },
          {
            label: "Kamp-administrasjon",
            path: `/dashboard/editions/${editionId}/results`,
            icon: ClipboardList,
          },
          {
            label: "Hendelser",
            path: `/dashboard/editions/${editionId}/events`,
            icon: Activity,
          },
          {
            label: "Storskjerm",
            path: `/dashboard/editions/${editionId}/scoreboard`,
            icon: Monitor,
          },
        ]
      : [];

  const editionPublicLinks: SidebarLinkItem[] =
    editionId && context?.edition
      ? [
          {
            label: "Påmelding",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/register`,
            icon: ExternalLink,
            external: true,
          },
          {
            label: "Reglement",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/rules`,
            icon: ExternalLink,
            external: true,
          },
          {
            label: "Scoreboard",
            path: `/competitions/${context.edition.competition_slug}/${context.edition.slug}/scoreboard`,
            icon: ExternalLink,
            external: true,
          },
        ]
      : [];

  return {
    context,
    editionId,
    effectiveCompetitionId,
    competitionLinks,
    competitionPublicLinks,
    editionLinks,
    editionPublicLinks,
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
    competitionPublicLinks,
    editionLinks,
    editionPublicLinks,
  } = useDashboardContext();

  const hasEditionContext = Boolean(editionId && context?.edition);
  const hasCompetitionContext = Boolean(
    !hasEditionContext && context?.competition,
  );
  const hasContext = hasEditionContext || hasCompetitionContext;

  return (
    <div className="space-y-5">
      {hasContext && context ? (
        <div className="space-y-3 border-b border-border pb-5">
          <p className="px-2.5 text-xs font-semibold text-muted-foreground">
            Aktiv kontekst
          </p>

          {hasEditionContext && context.edition ? (
            <div className="space-y-3">
              {/* Compact context header card with back-link to competition */}
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                {context.competition ? (
                  <Link
                    href={
                      `/dashboard/competitions/${context.competition.id}` as Route
                    }
                    onClick={onNavigate}
                    className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                  >
                    <ArrowLeft
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{context.competition.name}</span>
                  </Link>
                ) : null}
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-foreground">
                      {context.edition.label}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "inline-block h-1.5 w-1.5 rounded-full",
                          context.edition.status === "published"
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/50",
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        {translateEditionStatus(context.edition.status)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <nav aria-label="Utgavenavigasjon" className="space-y-0.5">
                {editionLinks.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.path === `/dashboard/editions/${editionId}`
                      ? pathname === item.path
                      : pathname.startsWith(item.path);
                  return (
                    <Link
                      key={item.path}
                      href={item.path as Route}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                        isActive
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {isActive ? (
                        <span
                          className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground/80 group-hover:text-foreground",
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {editionPublicLinks.length > 0 ? (
                <div className="space-y-1 pt-1">
                  <p className="px-2.5 text-xs font-medium text-muted-foreground/80">
                    Offentlige sider
                  </p>
                  <nav
                    aria-label="Offentlige utgavesider"
                    className="space-y-0.5"
                  >
                    {editionPublicLinks.map((item) => (
                      <Link
                        key={item.path}
                        href={item.path as Route}
                        onClick={onNavigate}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
                      >
                        <span className="truncate">{item.label}</span>
                        <ExternalLink
                          className="h-3.5 w-3.5 shrink-0 opacity-65"
                          aria-hidden="true"
                        />
                      </Link>
                    ))}
                  </nav>
                </div>
              ) : null}
            </div>
          ) : hasCompetitionContext && context.competition ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-sm font-bold text-foreground">
                    {context.competition.name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Konkurranse
                  </div>
                </div>
              </div>

              <nav aria-label="Konkurransenavigasjon" className="space-y-0.5">
                {competitionLinks.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.path ===
                    `/dashboard/competitions/${effectiveCompetitionId}`
                      ? pathname === item.path
                      : pathname.startsWith(item.path);
                  return (
                    <Link
                      key={item.path}
                      href={item.path as Route}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                        isActive
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {isActive ? (
                        <span
                          className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                      ) : null}
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground/80 group-hover:text-foreground",
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {competitionPublicLinks.length > 0 ? (
                <div className="space-y-1 pt-1">
                  <p className="px-2.5 text-xs font-medium text-muted-foreground/80">
                    Offentlig
                  </p>
                  {competitionPublicLinks.map((item) => (
                    <Link
                      key={item.path}
                      href={item.path as Route}
                      onClick={onNavigate}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
                    >
                      <span className="truncate">{item.label}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0 opacity-65"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-5">
        {sections.map((section) => (
          <div key={section.label} className="space-y-1">
            <p className="px-2.5 text-xs font-semibold text-muted-foreground">
              {section.label}
            </p>
            <nav aria-label={section.label} className="space-y-0.5">
              {section.links.map((link) => {
                const Icon = resolveGlobalIcon(link.href);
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
                      "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150",
                      isActive
                        ? "bg-accent font-semibold text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {isActive ? (
                      <span
                        className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        isActive
                          ? "text-primary"
                          : "text-muted-foreground/80 group-hover:text-foreground",
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{link.label}</span>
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

export function DashboardSidebar({ sections, user }: DashboardSidebarProps) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block">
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

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <DashboardNavContent sections={sections} />
        </div>

        {user ? (
          <div className="shrink-0 border-t border-border bg-muted/30 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary"
                aria-hidden="true"
              >
                {resolveUserInitials(user)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {user.name?.trim() || user.email}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.roleLabel}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
