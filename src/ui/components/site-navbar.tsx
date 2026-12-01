import type { Route } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { getSessionFromHeaders, userHasRole } from "@/server/auth";
import { AuthAction } from "@/ui/components/auth-action";
import { BrandMark } from "@/ui/components/brand-mark";
import {
  AdminDropdown,
  DesktopNavLinks,
  PublicMobileMenu,
  SiteHeaderShell,
} from "@/ui/components/navbar-menus";
import { ThemeToggle } from "@/ui/components/theme-toggle";

type SiteNavbarLayout = "public" | "dashboard" | "hero" | "auth";

type SiteNavbarProps = {
  layout?: SiteNavbarLayout;
};

const GLOBAL_ADMIN_ITEMS: Array<{ label: string; href: Route }> = [
  { label: "Oversikt", href: "/dashboard/admin/overview" },
  { label: "Revisjon", href: "/dashboard/admin/audit" },
  { label: "Ny konkurranse", href: "/dashboard/competitions/new" },
];

export async function SiteNavbar({ layout = "public" }: SiteNavbarProps) {
  const requestHeaders = await headers();
  const cookieStore = await cookies();
  const hasSessionCookie =
    Boolean(cookieStore.get("better-auth.session_token")) ||
    Boolean(cookieStore.get("__Secure-better-auth.session_token"));
  const session = await getSessionFromHeaders(new Headers(requestHeaders));
  const isGlobalAdmin = userHasRole(session, "global_admin");
  const isCompetitionAdmin = userHasRole(session, "competition_admin");
  const isTeamManager = userHasRole(session, "team_manager");
  const canInvite = isGlobalAdmin || isCompetitionAdmin || isTeamManager;
  const isAuthenticated = Boolean(session) || hasSessionCookie;
  const isHero = layout === "hero";
  const isAuth = layout === "auth";

  const navItems: Array<{ label: string; href: Route }> = isAuth
    ? []
    : isAuthenticated
      ? [
          { label: "Dashboard", href: "/dashboard" },
          { label: "Varsler", href: "/dashboard/notifications" },
          ...(canInvite
            ? [
                {
                  label: "Invitasjoner",
                  href: "/dashboard/invitations" as Route,
                },
              ]
            : []),
          { label: "Hjelp", href: "/hjelp" },
        ]
      : [{ label: "Hjelp", href: "/hjelp" as Route }];

  return (
    <SiteHeaderShell
      variant={isHero ? "hero" : "default"}
      hiddenOnMobile={layout === "dashboard"}
    >
      <div className="mx-auto flex min-h-14 w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:min-h-16 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-6">
          {layout !== "dashboard" && !isAuth && navItems.length > 0 ? (
            <PublicMobileMenu
              items={navItems}
              adminItems={isGlobalAdmin ? GLOBAL_ADMIN_ITEMS : []}
              isHero={isHero}
            />
          ) : null}

          <Link
            href={layout === "dashboard" ? "/dashboard" : "/"}
            className="flex shrink-0 items-center gap-2 font-display text-base font-bold tracking-tight transition-opacity duration-150 hover:opacity-90 sm:gap-2.5 sm:text-lg"
          >
            <BrandMark className={isHero ? "text-blue-400" : "text-primary"} />
            <span>Turneringsadmin</span>
          </Link>

          {navItems.length > 0 ? (
            <nav
              aria-label="Hovednavigasjon"
              className="hidden items-center gap-1 md:flex"
            >
              <DesktopNavLinks items={navItems} isHero={isHero} />

              {isAuthenticated && isGlobalAdmin ? (
                <AdminDropdown items={GLOBAL_ADMIN_ITEMS} />
              ) : null}
            </nav>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isAuth ? (
            <Link
              href="/hjelp"
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
            >
              Hjelp
            </Link>
          ) : (
            <AuthAction initialAuthenticated={isAuthenticated} />
          )}
          <ThemeToggle />
        </div>
      </div>
    </SiteHeaderShell>
  );
}
