import type { Route } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { getPublicCompetitionOverview } from "@/modules/public/competition-service";
import { getSessionFromHeaders } from "@/server/auth";
import { BrandMark } from "@/ui/components/brand-mark";
import { Button } from "@/ui/components/button";
import {
  CompetitionBrandBadge,
  CompetitionDesktopNav,
  CompetitionMobileMenu,
  type CompetitionNavItem,
} from "@/ui/components/competition-navbar";
import { SiteNavbar } from "@/ui/components/site-navbar";
import { ThemeToggle } from "@/ui/components/theme-toggle";

type CompetitionLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ competitionSlug: string }>;
};

export default async function PublicCompetitionLayout({
  children,
  params,
}: CompetitionLayoutProps) {
  const { competitionSlug } = await params;

  let overview: Awaited<
    ReturnType<typeof getPublicCompetitionOverview>
  > | null = null;
  try {
    overview = await getPublicCompetitionOverview(competitionSlug);
  } catch {
    overview = null;
  }

  if (!overview) {
    return (
      <>
        <SiteNavbar layout="public" />
        {children}
      </>
    );
  }

  const requestHeaders = await headers();
  const cookieStore = await cookies();
  const hasSessionCookie =
    Boolean(cookieStore.get("better-auth.session_token")) ||
    Boolean(cookieStore.get("__Secure-better-auth.session_token"));
  const session = await getSessionFromHeaders(new Headers(requestHeaders));
  const isAuthenticated = Boolean(session) || hasSessionCookie;

  const { competition, editions } = overview;
  const activeEdition =
    editions.find(
      (edition) =>
        edition.status === "published" &&
        edition.registration_status === "open",
    ) ??
    editions.find((edition) => edition.status === "published") ??
    editions[0] ??
    null;

  const navItems: CompetitionNavItem[] = [
    {
      label: "Oversikt",
      href: `/competitions/${competition.slug}` as Route,
      exact: true,
    },
  ];

  if (activeEdition) {
    if (
      activeEdition.status === "published" &&
      activeEdition.registration_status === "open"
    ) {
      navItems.push({
        label: "Påmelding",
        href: `/competitions/${competition.slug}/${activeEdition.slug}/register` as Route,
      });
    }

    navItems.push({
      label: "Scoreboard",
      href: `/competitions/${competition.slug}/${activeEdition.slug}/scoreboard` as Route,
    });

    if (activeEdition.has_rules) {
      navItems.push({
        label: "Reglement",
        href: `/competitions/${competition.slug}/${activeEdition.slug}/rules` as Route,
      });
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-[60] border-b border-border bg-card/95 text-foreground backdrop-blur-md">
        <div className="mx-auto flex min-h-14 w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:min-h-16 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-6">
            <CompetitionMobileMenu
              items={navItems}
              competitionName={competition.name}
            />

            <Link
              href={`/competitions/${competition.slug}` as Route}
              className="flex min-w-0 items-center gap-2.5 font-display text-base font-bold tracking-tight text-foreground transition-opacity duration-150 hover:opacity-90 sm:text-lg"
            >
              <CompetitionBrandBadge primaryColor={competition.primary_color} />
              <span className="truncate">{competition.name}</span>
            </Link>

            <CompetitionDesktopNav items={navItems} />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAuthenticated ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
            ) : (
              <Button asChild variant="ghost" size="sm">
                <Link href="/auth/login">Logg inn</Link>
              </Button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-muted-foreground sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            <BrandMark className="h-4 w-4 text-primary" />
            <span>Drevet av Turneringsadmin</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/hjelp"
              className="transition-colors duration-150 hover:text-foreground"
            >
              Hjelp og brukerveiledning
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
