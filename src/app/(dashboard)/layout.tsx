import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionFromHeaders, userHasRole } from "@/server/auth";
import { DashboardHeader } from "@/ui/components/dashboard-header";
import { DashboardSidebar } from "@/ui/components/dashboard-sidebar";
import { buildDashboardSections } from "@/ui/components/navigation-data";
import { SiteNavbar } from "@/ui/components/site-navbar";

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
  const dashboardSections = buildDashboardSections(roleFlags);

  return (
    <div className="page-shell flex min-h-screen flex-col">
      <SiteNavbar layout="dashboard" />
      <DashboardHeader sections={dashboardSections} />
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <DashboardSidebar sections={dashboardSections} />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
