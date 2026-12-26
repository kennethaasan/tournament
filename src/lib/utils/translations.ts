export function translateEditionStatus(status: string): string {
  switch (status) {
    case "published":
      return "Publisert";
    case "draft":
      return "Utkast";
    case "archived":
      return "Arkivert";
    default:
      return status;
  }
}

export function translateEditionFormat(format: string): string {
  switch (format) {
    case "round_robin":
      return "Seriespill";
    case "knockout":
      return "Sluttspill";
    case "hybrid":
      return "Gruppespill og sluttspill";
    default:
      return format;
  }
}

export function translateRole(role: string): string {
  switch (role) {
    case "global_admin":
      return "Global admin";
    case "competition_admin":
      return "Konkurranseadmin";
    case "team_manager":
      return "Lagleder";
    default:
      return role;
  }
}

export function translateEntryStatus(status: string): string {
  switch (status) {
    case "approved":
      return "Godkjent";
    case "pending":
      return "Venter";
    case "rejected":
      return "Avvist";
    case "withdrawn":
      return "Trukket";
    default:
      return status;
  }
}
