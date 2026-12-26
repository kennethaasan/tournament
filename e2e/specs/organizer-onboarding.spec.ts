import { expect, test } from "@playwright/test";

test.describe("Organizer onboarding", () => {
  test("highlights the primary onboarding CTA on the landing page", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: /Gjør turneringshverdagen enklere/i,
      }),
    ).toBeVisible();

    const brandLink = page.getByRole("link", {
      name: /Turneringsadmin/i,
    });
    await expect(brandLink).toHaveAttribute("href", "/");

    const helpNav = page.getByRole("link", { name: /^Hjelp$/i });
    await expect(helpNav).toHaveAttribute("href", "/hjelp");

    const startTournament = page.getByRole("link", {
      name: /Kom i gang/i,
    });
    await expect(startTournament).toHaveAttribute("href", "/dashboard");

    const helpGuide = page.getByRole("link", {
      name: /Les brukerveiledning/i,
    });
    await expect(helpGuide).toHaveAttribute("href", "/hjelp");
  });

  test("lists sensible role-based entry points on the landing page", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: /Kom raskt i gang/i }),
    ).toBeVisible();

    const mainDashboard = page.getByRole("link", {
      name: /Gå til hoveddashboard/i,
    });
    await expect(mainDashboard).toHaveAttribute("href", "/dashboard");

    const supportLink = page.getByRole("link", {
      name: /Se brukerveiledning/i,
    });
    await expect(supportLink).toHaveAttribute("href", "/hjelp");

    const entryPoints = [
      { title: "Opprett ny turnering", href: "/dashboard/competitions/new" },
      { title: "Gå til kontrollpanelet", href: "/dashboard" },
      { title: "Logg inn som lagleder", href: "/auth/login" },
      { title: "Brukerveiledning", href: "/hjelp" },
    ];

    for (const entry of entryPoints) {
      const link = page.getByRole("link", {
        name: new RegExp(entry.title, "i"),
      });
      await expect(link.first()).toHaveAttribute("href", entry.href);
    }
  });
});
