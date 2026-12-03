import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/auth.fixture";

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };
const SCREENSHOTS_DIR = path.resolve(process.cwd(), "e2e/__screenshots__");
const ARTIFACT_SCREENSHOTS_DIR = path.resolve(
  process.cwd(),
  "test-results/ui-screenshots",
);

async function waitForLoaded(page: Page) {
  await expect(page.getByText(/Laster|Henter utgavedetaljer/i)).toHaveCount(0, {
    timeout: 15_000,
  });
}

async function capturePage(
  page: Page,
  name: string,
  options?: { fullPage?: boolean; allowOverflow?: boolean },
) {
  await page.evaluate(() => document.fonts.ready);

  if (!options?.allowOverflow) {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(
      overflow,
      `Expected no horizontal overflow on "${name}", got ${overflow}px`,
    ).toBeLessThanOrEqual(2);
  }

  const baselinePath = path.join(SCREENSHOTS_DIR, `${name}.png`);
  if (existsSync(baselinePath)) {
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: options?.fullPage ?? true,
      animations: "disabled",
    });
  } else {
    mkdirSync(ARTIFACT_SCREENSHOTS_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(ARTIFACT_SCREENSHOTS_DIR, `${name}.png`),
      fullPage: options?.fullPage ?? true,
      animations: "disabled",
    });
  }
}

test.describe("UI/UX Visual Showcase", () => {
  test.setTimeout(120_000);

  test("public and auth pages (desktop & mobile)", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);

    // 1. Landing page — light desktop (above the fold + full page)
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, "01-landing-desktop-fold", {
      fullPage: false,
    });
    await capturePage(page, "02-landing-desktop-full");

    // Interactive preview: switch to Julecup theme
    await page.getByRole("button", { name: "Juletema" }).click();
    await expect(page.getByText("Vanvikan Julecup 2025")).toBeVisible();
    await capturePage(page, "03-landing-desktop-julecup-preview", {
      fullPage: false,
    });

    // Dark mode on landing
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, "04-landing-desktop-dark");
    await page.emulateMedia({ colorScheme: "light" });

    // 2. Help / documentation page
    await page.goto("/hjelp", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Brukerveiledning/i }).first(),
    ).toBeVisible();
    await capturePage(page, "05-help-desktop", { fullPage: false });

    // 3. Auth pages
    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Logg inn/i }),
    ).toBeVisible();
    await capturePage(page, "06-login-desktop");

    await page.goto("/auth/signup", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Opprett konto/i }),
    ).toBeVisible();
    await capturePage(page, "07-signup-desktop");

    await page.goto("/auth/forgot-password", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Glemt passord/i }),
    ).toBeVisible();
    await capturePage(page, "40-forgot-password-desktop");

    await page.goto("/auth/reset-password?token=demo-token", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Velg nytt passord/i }),
    ).toBeVisible();
    await capturePage(page, "41-reset-password-desktop");

    await page.goto("/auth/invitations/demo-token", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Godta invitasjonen din/i }),
    ).toBeVisible();
    await capturePage(page, "49-auth-invitation-accept-desktop");

    // 4. Mobile views (390x844)
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, "08-landing-mobile");

    await page.goto("/hjelp", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Brukerveiledning/i }).first(),
    ).toBeVisible();
    await capturePage(page, "09-help-mobile", { fullPage: false });

    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Logg inn/i }),
    ).toBeVisible();
    await capturePage(page, "10-login-mobile");
  });

  test("scoreboard pages (desktop, Christmas theme, storskjerm & mobile)", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);

    // Public scoreboard — competition's own color theme
    await page.goto("/competitions/trondheim-cup/2025/scoreboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await page
      .getByLabel("Velg temakilde")
      .selectOption("competition");
    await capturePage(page, "11-scoreboard-desktop");

    // Public scoreboard — Christmas theme (Julecup)
    await page.goto(
      "/competitions/trondheim-cup/2025/scoreboard?theme=christmas",
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await page.getByLabel("Velg temakilde").selectOption("season");
    await capturePage(page, "12-scoreboard-christmas-desktop");

    // Storskjerm broadcast mode
    await page.getByRole("tab", { name: /Storskjerm/i }).click();
    await capturePage(page, "13-scoreboard-storskjerm-desktop", {
      fullPage: false,
    });

    // Mobile scoreboard (390x844, explicitly in audience landing mode)
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto("/competitions/trondheim-cup/2025/scoreboard?mode=landing", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, "14-scoreboard-mobile");

    // Public competition overview, registration, and rules pages (desktop & mobile)
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await page.goto("/competitions/trondheim-cup", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, "30-public-competition-desktop");

    await page.goto("/competitions/trondheim-cup/2025/register", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Påmelding til 2025/i }),
    ).toBeVisible();
    await capturePage(page, "31-public-registration-desktop");

    await page.goto("/competitions/trondheim-cup/2025/rules", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Kampregler for 2025/i }),
    ).toBeVisible();
    await capturePage(page, "32-public-rules-desktop");

    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto("/competitions/trondheim-cup", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, "33-public-competition-mobile");
  });

  test("authenticated dashboard and edition pages (desktop & mobile)", async ({
    page,
    loginAs,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await loginAs("globalAdmin");

    // 1. Dashboard home
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Oversikt og snarveier/i }),
    ).toBeVisible();
    await capturePage(page, "15-dashboard-home-desktop");

    // 2. Global admin overview
    await page.goto("/dashboard/admin/overview", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Plattformsstatus og konkurranser/i }),
    ).toBeVisible();
    await capturePage(page, "16-admin-overview-desktop");

    // Discover first seeded competition link for deep pages
    const firstCompetitionHref = await page
      .locator('a[href^="/dashboard/competitions/"]:not([href$="/new"])')
      .first()
      .getAttribute("href");

    // 3. Audit log
    await page.goto("/dashboard/admin/audit", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Revisjonslogg/i }),
    ).toBeVisible();
    await capturePage(page, "17-admin-audit-desktop");

    // 4. Invitations, notifications, and new competition
    await page.goto("/dashboard/invitations", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, "18-invitations-desktop");

    await page.goto("/dashboard/notifications", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, "19-notifications-desktop");

    await page.goto("/dashboard/competitions/new", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, "20-competition-new-desktop");

    // 5. Competition detail + edition management pages (if seeded)
    let publishedEditionBase: string | null = null;
    if (firstCompetitionHref) {
      const compBase = firstCompetitionHref.replace(/\/$/, "");
      await page.goto(compBase, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByText("Aktiv kontekst")).toBeVisible();
      await capturePage(page, "21-competition-detail-desktop");

      // Prefer the published edition so edition pages showcase populated matches/teams/events
      const publishedEditionLink = page
        .locator("li", { hasText: "Publisert" })
        .locator('a[href^="/dashboard/editions/"]')
        .first();
      const firstEditionHref =
        (await publishedEditionLink.count()) > 0
          ? await publishedEditionLink.getAttribute("href")
          : await page
              .locator('a[href^="/dashboard/editions/"]')
              .first()
              .getAttribute("href");

      // Competition subpages: venues + new edition
      await page.goto(`${compBase}/venues`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("main")).toBeVisible();
      await waitForLoaded(page);
      await capturePage(page, "42-competition-venues-desktop");

      await page.goto(`${compBase}/editions/new`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("main")).toBeVisible();
      await waitForLoaded(page);
      await capturePage(page, "43-edition-new-desktop");

      if (firstEditionHref) {
        const editionBase = firstEditionHref.replace(/\/$/, "");
        publishedEditionBase = editionBase;
        const editionPages: Array<[string, string]> = [
          [editionBase, "22-edition-overview-desktop"],
          [`${editionBase}/schedule`, "23-edition-schedule-desktop"],
          [`${editionBase}/teams`, "24-edition-teams-desktop"],
          [`${editionBase}/results`, "25-edition-results-desktop"],
          [
            `${editionBase}/scoreboard`,
            "26-edition-scoreboard-settings-desktop",
          ],
        ];

        for (const [href, shotName] of editionPages) {
          await page.goto(href, { waitUntil: "domcontentloaded" });
          await expect(page.getByRole("main")).toBeVisible();
          await waitForLoaded(page);
          await capturePage(page, shotName);

          if (shotName === "25-edition-results-desktop") {
            const firstEditButton = page
              .getByRole("button", { name: /^Rediger$/i })
              .first();
            if (await firstEditButton.isVisible()) {
              await firstEditButton.click();
              await expect(page.getByRole("dialog")).toBeVisible();
              await expect(
                page.getByRole("button", { name: /Lagre kamp/i }),
              ).toBeVisible();
              await waitForLoaded(page);
              await expect(
                page.getByRole("button", { name: /Annen hendelse/i }),
              ).toBeVisible();
              await capturePage(page, "34-edition-match-editor-modal", {
                fullPage: false,
              });
              await page.keyboard.press("Escape");
              await expect(page.getByRole("dialog")).toBeHidden();
            }
          }
        }

        await page.goto(`${editionBase}/events`, {
          waitUntil: "domcontentloaded",
        });
        await expect(page.getByRole("main")).toBeVisible();
        await waitForLoaded(page);
        await capturePage(page, "35-edition-events-desktop");

        // Dark mode verification on key dashboard pages (competition detail, edition overview, matchday results)
        await page.emulateMedia({ colorScheme: "dark" });

        await page.goto(compBase, { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("main")).toBeVisible();
        await expect(page.getByText("Aktiv kontekst")).toBeVisible();
        await capturePage(page, "44-competition-detail-dark-desktop");

        await page.goto(editionBase, { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("main")).toBeVisible();
        await waitForLoaded(page);
        await capturePage(page, "45-edition-overview-dark-desktop");

        await page.goto(`${editionBase}/results`, {
          waitUntil: "domcontentloaded",
        });
        await expect(page.getByRole("main")).toBeVisible();
        await waitForLoaded(page);
        await capturePage(page, "46-edition-results-dark-desktop");

        await page.emulateMedia({ colorScheme: "light" });
      }
    }

    // 6. Mobile dashboard + off-canvas drawer verification
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto("/dashboard/admin/overview", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Plattformsstatus og konkurranser/i }),
    ).toBeVisible();
    await capturePage(page, "27-admin-overview-mobile");

    // Open mobile navigation drawer and verify full navigation + sign out
    await page.getByRole("button", { name: /Meny/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Navigasjon/i }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Logg ut/i })).toBeVisible();
    await capturePage(page, "28-dashboard-mobile-drawer", {
      fullPage: false,
    });
    await page.keyboard.press("Escape");

    // Mobile audit table (stacked @container layout)
    await page.goto("/dashboard/admin/audit", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Revisjonslogg/i }),
    ).toBeVisible();
    await capturePage(page, "29-admin-audit-mobile");

    // Mobile matchday results view
    if (publishedEditionBase) {
      await page.goto(`${publishedEditionBase}/results`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByRole("main")).toBeVisible();
      await waitForLoaded(page);
      await capturePage(page, "47-edition-results-mobile");
    }
  });

  test("competition admin competitions list page (desktop)", async ({
    page,
    loginAs,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await loginAs("competitionAdmin");

    await page.goto("/dashboard/competitions", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Dine konkurranser/i }),
    ).toBeVisible();
    await capturePage(page, "48-competition-admin-competitions-desktop");
  });

  test("team rename deadline states on roster and squad pages (desktop)", async ({
    page,
    loginAs,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await loginAs("teamManager");

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Mine lag/i }),
    ).toBeVisible();
    await capturePage(page, "50-team-manager-dashboard-desktop");
    const rosterHref = await page
      .locator('a[href^="/dashboard/teams/"][href$="/roster"]')
      .first()
      .getAttribute("href");
    const squadHref = await page
      .locator('a[href^="/dashboard/editions/"][href$="/squad"]')
      .first()
      .getAttribute("href");

    expect(rosterHref).toBeTruthy();
    expect(squadHref).toBeTruthy();

    let policyOverride: {
      is_admin: boolean;
      is_locked_for_manager: boolean;
      can_add: boolean;
      can_modify: boolean;
      can_rename: boolean;
      reason: string | null;
      rename_reason: string | null;
      rename_deadline_at: string | null;
    } = {
      is_admin: false,
      is_locked_for_manager: false,
      can_add: true,
      can_modify: true,
      can_rename: true,
      reason: null,
      rename_reason: null,
      rename_deadline_at: "2026-12-20T22:59:00.000Z",
    };

    const interceptPolicy = async (
      route: Parameters<Parameters<Page["route"]>[1]>[0],
    ) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const json = (await response.json()) as Record<string, unknown>;
      if (!("edit_policy" in json)) {
        await route.fulfill({ response, json });
        return;
      }
      await route.fulfill({
        response,
        json: {
          ...json,
          edit_policy: policyOverride,
        },
      });
    };

    await page.route("**/api/teams/*", interceptPolicy);
    await page.route("**/api/squads/*/members", interceptPolicy);

    // 1. Before registration deadline — Roster page shows deadline + "Endre navn"
    await page.goto(rosterHref ?? "/dashboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await waitForLoaded(page);
    await expect(
      page.getByRole("button", { name: /^Endre navn$/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/Lagnavn kan endres frem til påmeldingsfristen:/i),
    ).toBeVisible();
    await capturePage(page, "36-team-roster-rename-open-desktop");

    // 2. Before registration deadline — Squad page with inline rename form open
    await page.goto(squadHref ?? "/dashboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await waitForLoaded(page);
    const renameSquadBtn = page.getByRole("button", {
      name: /Endre lagnavn/i,
    });
    await expect(renameSquadBtn).toBeVisible();
    await renameSquadBtn.click();
    await expect(page.getByLabel("Lagnavn")).toBeVisible();
    await capturePage(page, "37-edition-squad-rename-open-desktop");

    // 3. After registration deadline — Name locked, player edits still enabled
    policyOverride = {
      is_admin: false,
      is_locked_for_manager: false,
      can_add: true,
      can_modify: true,
      can_rename: false,
      reason: null,
      rename_reason:
        "Påmeldingsfristen har utløpt. Lagnavnet kan kun endres av turneringsadministrator.",
      rename_deadline_at: "2026-12-01T10:00:00.000Z",
    };

    await page.goto(rosterHref ?? "/dashboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await waitForLoaded(page);
    await expect(page.getByText("Lagnavn låst")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Endre navn$/i }),
    ).toHaveCount(0);
    await capturePage(page, "38-team-roster-rename-locked-desktop");

    await page.goto(squadHref ?? "/dashboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await waitForLoaded(page);
    await expect(page.getByText("Lagnavn låst")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Endre lagnavn/i }),
    ).toHaveCount(0);
    await capturePage(page, "39-edition-squad-rename-locked-desktop");
  });
});
