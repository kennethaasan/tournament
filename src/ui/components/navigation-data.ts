export type NavLink = {
  label: string;
  href: string;
  description: string;
};

export type NavSection = {
  label: string;
  links: NavLink[];
};

export type RoleFlags = {
  isGlobalAdmin: boolean;
  isCompetitionAdmin: boolean;
  isTeamManager: boolean;
};

export const navigationLinks = [
  {
    label: "Dashboard",
    href: "/dashboard",
    description: "Oversikt over dine konkurranser, lag og oppgaver.",
  },
  {
    label: "Invitasjoner",
    href: "/dashboard/invitations",
    description:
      "Inviter administratorer og med-lagledere til turneringer og lag.",
  },
  {
    label: "Varsler",
    href: "/dashboard/notifications",
    description: "Følg frister, endringer og tvister på ett sted.",
  },
  {
    label: "Mine konkurranser",
    href: "/dashboard/competitions",
    description: "Administrer konkurranser og utgaver du har tilgang til.",
  },
  {
    label: "Alle konkurranser",
    href: "/dashboard/admin/overview",
    description: "Plattformstatus, nøkkeltall og alle konkurranser.",
  },
  {
    label: "Revisjonslogg",
    href: "/dashboard/admin/audit",
    description: "Spor hendelser per konkurranse, utgave og bruker.",
  },
  {
    label: "Ny konkurranse",
    href: "/dashboard/competitions/new",
    description: "Opprett ny konkurranse og klargjør første utgave.",
  },
  {
    label: "Brukerveiledning",
    href: "/hjelp",
    description: "Steg-for-steg guide til turnering, kamper og storskjerm.",
  },
] satisfies Readonly<
  [NavLink, NavLink, NavLink, NavLink, NavLink, NavLink, NavLink, NavLink]
>;

export function buildDashboardSections(flags: RoleFlags): NavSection[] {
  const canInvite =
    flags.isGlobalAdmin || flags.isCompetitionAdmin || flags.isTeamManager;
  const hasAnyRole =
    flags.isGlobalAdmin || flags.isCompetitionAdmin || flags.isTeamManager;

  const [
    dashboardLink,
    invitationLink,
    notificationLink,
    competitionsLink,
    allCompetitionsLink,
    auditLink,
    newCompetitionLink,
    helpLink,
  ] = navigationLinks;

  const overviewLinks: NavLink[] = [dashboardLink, notificationLink];

  if (canInvite) {
    overviewLinks.push(invitationLink);
  }

  const sections: NavSection[] = [
    {
      label: "Oversikt",
      links: overviewLinks,
    },
  ];

  if (flags.isGlobalAdmin) {
    sections.push({
      label: "Global administrasjon",
      links: [allCompetitionsLink, newCompetitionLink, auditLink],
    });
  } else if (flags.isCompetitionAdmin) {
    sections.push({
      label: "Konkurranser",
      links: [competitionsLink, newCompetitionLink],
    });
  } else if (!hasAnyRole) {
    sections.push({
      label: "Konkurranser",
      links: [newCompetitionLink],
    });
  }

  sections.push({
    label: "Ressurser",
    links: [helpLink],
  });

  return sections.filter((section) => section.links.length > 0);
}
