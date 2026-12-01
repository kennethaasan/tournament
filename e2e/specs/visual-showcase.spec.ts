import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "../fixtures/auth.fixture";

const SCREENSHOT_DIR = join(process.cwd(), "test-results", "ui-screenshots");
const BASELINE_DIR = join(process.cwd(), "e2e", "__screenshots__");

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };

async function waitForLoaded(page: Page) {
  await expect(page.getByText(/Laster|Henter utgavedetaljer/i)).toHaveCount(0, {
    timeout: 15_000,
  });
}

async function capturePage(
  page: Page,
  testInfo: TestInfo,
  name: string,
  options?: { fullPage?: boolean; allowOverflow?: boolean },
) {
  await mkdir(SCREENSHOT_DIR, { recursive: true });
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

  const fullPage = options?.fullPage ?? true;
  const baselinePath = join(BASELINE_DIR, `${name}.png`);

  if (existsSync(baselinePath)) {
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage,
      animations: "disabled",
    });
  } else {
    const filePath = join(SCREENSHOT_DIR, `${name}.png`);
    const buffer = await page.screenshot({
      path: filePath,
      fullPage,
      animations: "disabled",
    });

    await testInfo.attach(name, {
      body: buffer,
      contentType: "image/png",
    });
  }
}

test.describe("UI/UX Visual Showcase", () => {
  test.setTimeout(120_000);

  test("public and auth pages (desktop & mobile)", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);

    // 1. Landing page — light desktop (above the fold + full page)
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "01-landing-desktop-fold", {
      fullPage: false,
    });
    await capturePage(page, testInfo, "02-landing-desktop-full");

    // Interactive preview: switch to Julecup theme
    await page.getByRole("button", { name: "Juletema" }).click();
    await expect(page.getByText("Vanvikan Julecup 2025")).toBeVisible();
    await capturePage(page, testInfo, "03-landing-desktop-julecup-preview", {
      fullPage: false,
    });

    // Dark mode on landing
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "04-landing-desktop-dark");
    await page.emulateMedia({ colorScheme: "light" });

    // 2. Help / documentation page
    await page.goto("/hjelp", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Brukerveiledning/i }).first(),
    ).toBeVisible();
    await capturePage(page, testInfo, "05-help-desktop", { fullPage: false });

    // 3. Auth pages
    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Logg inn/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "06-login-desktop");

    await page.goto("/auth/signup", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Opprett konto/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "07-signup-desktop");

    // 4. Mobile views (390x844)
    await page.setViewportSize(MOBILE_VIEWPORT);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Gjør turneringshverdagen enklere/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "08-landing-mobile");

    await page.goto("/hjelp", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Brukerveiledning/i }).first(),
    ).toBeVisible();
    await capturePage(page, testInfo, "09-help-mobile", { fullPage: false });

    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Logg inn/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "10-login-mobile");
  });

  test("scoreboard pages (desktop, Christmas theme, storskjerm & mobile)", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);

    // Public scoreboard — default theme
    await page.goto("/competitions/trondheim-cup/2025/scoreboard", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "11-scoreboard-desktop");

    // Public scoreboard — Christmas theme (Julecup)
    await page.goto(
      "/competitions/trondheim-cup/2025/scoreboard?theme=christmas",
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "12-scoreboard-christmas-desktop");

    // Storskjerm broadcast mode
    await page.getByRole("tab", { name: /Storskjerm/i }).click();
    await capturePage(page, testInfo, "13-scoreboard-storskjerm-desktop", {
      fullPage: false,
    });

    // Mobile scoreboard (390x844, explicitly in audience landing mode)
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(
      "/competitions/trondheim-cup/2025/scoreboard?mode=landing",
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByRole("heading", { name: /Trondheim Cup/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "14-scoreboard-mobile");
  });

  test("authenticated dashboard and edition pages (desktop & mobile)", async ({
    page,
    loginAs,
  }, testInfo) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await loginAs("globalAdmin");

    // 1. Dashboard home
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Oversikt og snarveier/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "15-dashboard-home-desktop");

    // 2. Global admin overview
    await page.goto("/dashboard/admin/overview", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByRole("heading", { name: /Plattformsstatus og konkurranser/i }),
    ).toBeVisible();
    await capturePage(page, testInfo, "16-admin-overview-desktop");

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
    await capturePage(page, testInfo, "17-admin-audit-desktop");

    // 4. Invitations, notifications, and new competition
    await page.goto("/dashboard/invitations", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, testInfo, "18-invitations-desktop");

    await page.goto("/dashboard/notifications", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, testInfo, "19-notifications-desktop");

    await page.goto("/dashboard/competitions/new", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByRole("main")).toBeVisible();
    await capturePage(page, testInfo, "20-competition-new-desktop");

    // 5. Competition detail + edition management pages (if seeded)
    if (firstCompetitionHref) {
      await page.goto(firstCompetitionHref, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("main")).toBeVisible();
      await capturePage(page, testInfo, "21-competition-detail-desktop");

      const firstEditionHref = await page
        .locator('a[href^="/dashboard/editions/"]')
        .first()
        .getAttribute("href");

      if (firstEditionHref) {
        const editionBase = firstEditionHref.replace(/\/$/, "");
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
          await capturePage(page, testInfo, shotName);
        }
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
    await capturePage(page, testInfo, "27-admin-overview-mobile");

    // Open mobile navigation drawer and verify full navigation + sign out
    await page.getByRole("button", { name: /Meny/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Navigasjon/i }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Logg ut/i })).toBeVisible();
    await capturePage(page, testInfo, "28-dashboard-mobile-drawer", {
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
    await capturePage(page, testInfo, "29-admin-audit-mobile");
  });
});
