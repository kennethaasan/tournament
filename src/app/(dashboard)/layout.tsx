import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTeamsForUser } from "@/modules/admin/service";
import { getSessionFromHeaders, userHasRole } from "@/server/auth";
import { DashboardHeader } from "@/ui/components/dashboard-header";
import { DashboardSidebar } from "@/ui/components/dashboard-sidebar";
import { buildDashboardSections } from "@/ui/components/navigation-data";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const session = await getSessionFromHeaders(headersList);

  if (!session) {
    redirect("/auth/login");
  }
  const roleFlags = {
    isGlobalAdmin: userHasRole(session, "global_admin"),
    isCompetitionAdmin: userHasRole(session, "competition_admin"),
    isTeamManager: userHasRole(session, "team_manager"),
  };
  const canManageEditions =
    roleFlags.isGlobalAdmin || roleFlags.isCompetitionAdmin;
  const roleLabel = roleFlags.isGlobalAdmin
    ? "Global admin"
    : roleFlags.isCompetitionAdmin
      ? "Konkurranseadmin"
      : roleFlags.isTeamManager
        ? "Lagleder"
        : "Bruker";
  const dashboardSections = buildDashboardSections(roleFlags);
  const sidebarUser = {
    name: session.user.name,
    email: session.user.email,
    roleLabel,
  };

  const managedTeams =
    roleFlags.isTeamManager && session.user.id
      ? (await getTeamsForUser(session.user.id)).map((team) => ({
          id: team.id,
          name: team.name,
        }))
      : [];

  return (
    <div className="page-shell flex min-h-screen">
      <DashboardSidebar
        sections={dashboardSections}
        user={sidebarUser}
        teams={managedTeams}
        canManageEditions={canManageEditions}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          sections={dashboardSections}
          user={sidebarUser}
          teams={managedTeams}
          canManageEditions={canManageEditions}
        />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
