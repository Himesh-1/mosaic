import { expect, test, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "tablet", width: 1024, height: 768 },
  { name: "compact-tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
  { name: "small-mobile", width: 360, height: 800 },
] as const;

const routes = [
  { name: "home", path: "/" },
  { name: "space-overview", path: "/spaces/demo" },
] as const;

async function settle(page: Page) {
  await page
    .waitForLoadState("networkidle", { timeout: 4_000 })
    .catch(() => {});
  await page.waitForTimeout(250);
}

test("Capture and verify Home and Space Overview across responsive viewports", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const artifactRoot = process.env.MOSAIC_PHASE4_DIR;
  const stage = process.env.MOSAIC_PHASE4_STAGE || "after";
  const outputDirectory = artifactRoot
    ? path.resolve(artifactRoot, stage)
    : undefined;
  if (outputDirectory) await mkdir(outputDirectory, { recursive: true });

  const diagnostics: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error")
      diagnostics.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => diagnostics.push(`page: ${error.message}`));

  const evidence: Array<Record<string, unknown>> = [];
  const hostReachability: Array<Record<string, unknown>> = [];
  for (const route of routes) {
    for (const viewport of viewports) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.addInitScript(() => {
        localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
      });
      const response = await page.goto(route.path, {
        waitUntil: "domcontentloaded",
      });
      await settle(page);

      const layout = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        viewportHeight: window.innerHeight,
        documentHeight: document.documentElement.scrollHeight,
      }));
      const initialShareClearance =
        route.name === "space-overview" && viewport.width <= 390
          ? await page.evaluate(() => {
              const nav =
                document.querySelector<HTMLElement>(".mobile-bottom-nav");
              const shareDock = document.querySelector<HTMLElement>(
                ".communal-share-dock-card",
              );
              const primaryShareRow = document.querySelector<HTMLElement>(
                ".share-dock-main-row",
              );
              if (!nav || !shareDock || !primaryShareRow) return null;
              const navRect = nav.getBoundingClientRect();
              const shareRect = shareDock.getBoundingClientRect();
              return {
                navTop: navRect.top,
                shareTop: shareRect.top,
                shareBottom: shareRect.bottom,
                primaryControlsBottom:
                  primaryShareRow.getBoundingClientRect().bottom,
                shareDockOverlapsNavigation:
                  shareRect.top < navRect.bottom &&
                  shareRect.bottom > navRect.top,
              };
            })
          : undefined;
      expect(
        layout.documentWidth,
        `${route.path} overflows at ${viewport.width}px: ${JSON.stringify(layout)}`,
      ).toBeLessThanOrEqual(layout.viewportWidth);
      if (initialShareClearance) {
        expect(
          initialShareClearance.primaryControlsBottom,
          `primary Share controls overlap fixed navigation at ${viewport.width}px: ${JSON.stringify(initialShareClearance)}`,
        ).toBeLessThanOrEqual(initialShareClearance.navTop);
      }

      if (route.name === "space-overview") {
        await expect(page.locator(".space-content-area")).toBeVisible();
        await expect(page.getByRole("navigation", { name: "Space navigation" }))
          .toBeVisible({ timeout: viewport.width <= 767 ? 5_000 : 1_000 })
          .catch(async () => {
            if (viewport.width > 767)
              await expect(
                page.getByRole("navigation", { name: "Space sections" }),
              ).toBeVisible();
            else throw new Error("Mobile Space navigation was not visible");
          });
      } else {
        await expect(page.locator("h1").first()).toBeVisible();
      }

      const screenshot = `${route.name}__${viewport.width}x${viewport.height}.png`;
      if (outputDirectory) {
        await page.screenshot({
          path: path.join(outputDirectory, screenshot),
          fullPage: true,
          animations: "disabled",
        });
      }
      evidence.push({
        route: route.path,
        viewport,
        httpStatus: response?.status() ?? null,
        title: await page.title(),
        h1: await page.locator("h1").allTextContents(),
        layout,
        initialShareClearance,
        screenshot: outputDirectory ? screenshot : null,
      });
    }
  }

  for (const host of ["127.0.0.1", "localhost"]) {
    try {
      const response = await page.goto(`http://${host}:3000/`, {
        waitUntil: "domcontentloaded",
        timeout: 10_000,
      });
      hostReachability.push({ host, status: response?.status() ?? null });
      if (host === "127.0.0.1") expect(response?.status()).toBe(200);
    } catch (error) {
      hostReachability.push({
        host,
        error: error instanceof Error ? error.message : String(error),
      });
      if (host === "127.0.0.1") throw error;
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await settle(page);
  const createSpace = page.getByRole("button", { name: "Create a Space" });
  await createSpace.focus();
  await expect(createSpace).toBeFocused();
  await page.keyboard.press("Enter");
  const signInDialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(signInDialog).toBeVisible();
  if (outputDirectory) {
    await page.screenshot({
      path: path.join(outputDirectory, "home-create-sign-in__1440x900.png"),
      fullPage: true,
      animations: "disabled",
    });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/spaces/demo", { waitUntil: "domcontentloaded" });
  await settle(page);
  const organizeLink = page.getByRole("button", { name: /View Organize/ });
  await organizeLink.focus();
  await expect(organizeLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tab=organize/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/spaces/demo", { waitUntil: "domcontentloaded" });
  await settle(page);
  const mobileNavigation = page.getByRole("navigation", {
    name: "Space navigation",
  });
  const moreButton = mobileNavigation.getByRole("button", { name: "More" });
  await moreButton.focus();
  await expect(moreButton).toBeFocused();
  await page.keyboard.press("Enter");
  const sectionsDrawer = page.getByRole("dialog", { name: "Space sections" });
  await expect(sectionsDrawer).toBeVisible();
  if (outputDirectory) {
    await page.screenshot({
      path: path.join(
        outputDirectory,
        "space-mobile-navigation-open__390x844.png",
      ),
      fullPage: true,
      animations: "disabled",
    });
  }
  await page.keyboard.press("Escape");
  await expect(sectionsDrawer).toBeHidden();

  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  const bottomClearance = await page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>(".mobile-bottom-nav");
    const content = document.querySelector<HTMLElement>(".space-content-area");
    if (!nav || !content) return null;
    const navTop = nav.getBoundingClientRect().top;
    const controls = Array.from(
      content.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    });
    const lastControl = controls.sort(
      (a, b) =>
        b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom,
    )[0];
    return {
      navTop,
      navHeight: nav.getBoundingClientRect().height,
      lastControlBottom: lastControl?.getBoundingClientRect().bottom ?? null,
    };
  });
  expect(bottomClearance).not.toBeNull();
  expect(bottomClearance!.lastControlBottom).not.toBeNull();
  expect(bottomClearance!.lastControlBottom!).toBeLessThanOrEqual(
    bottomClearance!.navTop,
  );

  if (outputDirectory) {
    await writeFile(
      path.join(outputDirectory, "evidence.json"),
      JSON.stringify(
        {
          stage,
          evidence,
          hostReachability,
          interactions: [
            "keyboard create dialog",
            "keyboard Organize navigation",
            "keyboard mobile More drawer",
            "mobile bottom navigation clearance",
          ],
          bottomClearance,
          diagnostics,
        },
        null,
        2,
      ),
    );
  }
});
