import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const screenshotRoot = process.env.MOSAIC_PHASE2_DIR;
const phase2Measurements: Array<Record<string, unknown>> = [];

async function captureAfter(
  page: Page,
  route: string,
  width: number,
  height: number,
) {
  if (!screenshotRoot) return;
  const directory = path.join(screenshotRoot, "after");
  mkdirSync(directory, { recursive: true });
  const routeName = route === "/drop" ? "quickdrop" : "space-overview";
  await page.screenshot({
    path: path.join(directory, `${routeName}__${width}x${height}.png`),
    fullPage: true,
  });
}

async function expectNoHorizontalPageOverflow(page: Page) {
  const measurements = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  expect(
    measurements.documentWidth,
    `document width ${measurements.documentWidth}px exceeds viewport ${measurements.viewportWidth}px`,
  ).toBeLessThanOrEqual(measurements.viewportWidth);
  return measurements;
}

test.beforeEach(async ({ page }) => {
  // This only dismisses the demo tour in the explicitly labeled sample Space.
  await page.addInitScript(() => {
    localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
  });
});

test("QuickDrop fits phone, tablet, and desktop viewports without hiding actions", async ({
  page,
}) => {
  const viewports = [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [360, 800],
  ] as const;

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/drop", { waitUntil: "domcontentloaded" });
    const connectButton = page.getByRole("button", { name: /connect/i });
    const pinInput = page.getByRole("textbox", { name: "Enter 4-digit PIN" });
    await expect(connectButton).toBeVisible();
    await expect(pinInput).toBeVisible();
    await expect(pinInput).toHaveAttribute("placeholder", "Enter PIN");
    await expect(
      page.getByRole("button", { name: /beam files \/ host drop/i }),
    ).toBeVisible();
    const measurements = await expectNoHorizontalPageOverflow(page);
    phase2Measurements.push({ route: "/drop", width, height, ...measurements });

    const buttonBounds = await connectButton.boundingBox();
    expect(buttonBounds).not.toBeNull();
    expect(buttonBounds!.x + buttonBounds!.width).toBeLessThanOrEqual(
      width + 0.5,
    );
    await captureAfter(page, "/drop", width, height);
  }

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/drop", { waitUntil: "domcontentloaded" });
  const pinInput = page.getByRole("textbox", { name: "Enter 4-digit PIN" });
  await pinInput.focus();
  await expect(pinInput).toBeFocused();
});

test("Space Overview fits desktop, tablet, and phone widths", async ({
  page,
}) => {
  const viewports = [
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ] as const;

  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/spaces/demo", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".space-content-area")).toBeVisible();
    const measurements = await expectNoHorizontalPageOverflow(page);
    phase2Measurements.push({
      route: "/spaces/demo",
      width,
      height,
      ...measurements,
    });

    if (width <= 767) {
      await expect(
        page.getByRole("navigation", { name: "Space navigation" }),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("navigation", { name: "Space sections" }),
      ).toBeVisible();
    }
    await captureAfter(page, "/spaces/demo", width, height);
  }
});

test("Space mobile navigation reserves bottom clearance and keeps drawers and focused controls usable", async ({
  page,
}) => {
  if (screenshotRoot)
    mkdirSync(path.join(screenshotRoot, "after"), { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/spaces/demo", { waitUntil: "domcontentloaded" });
  const navigation = page.getByRole("navigation", { name: "Space navigation" });
  await expect(navigation).toBeVisible();

  const readBottomClearance = async () => {
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    return page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".mobile-bottom-nav")!;
      const navRect = nav.getBoundingClientRect();
      const content = document.querySelector<HTMLElement>(
        ".space-content-area",
      )!;
      const controls = [
        ...content.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((element) => {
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
        navPosition: getComputedStyle(nav).position,
        navTop: navRect.top,
        navHeight: navRect.height,
        navBottom: navRect.bottom,
        viewportHeight: window.innerHeight,
        contentPaddingBottom: Number.parseFloat(
          getComputedStyle(document.querySelector(".space-main")!)
            .paddingBottom,
        ),
        lastControlBottom: lastControl?.getBoundingClientRect().bottom ?? null,
        lastControlName:
          lastControl?.getAttribute("aria-label") ||
          lastControl?.textContent?.trim().slice(0, 80) ||
          lastControl?.tagName,
      };
    });
  };

  const overviewClearance = await readBottomClearance();
  phase2Measurements.push({
    route: "/spaces/demo",
    state: "overview-bottom",
    ...overviewClearance,
  });
  expect(overviewClearance.navPosition).toBe("fixed");
  expect(overviewClearance.navBottom).toBeLessThanOrEqual(
    overviewClearance.viewportHeight + 0.5,
  );
  expect(overviewClearance.contentPaddingBottom).toBeGreaterThanOrEqual(
    overviewClearance.navHeight + 15,
  );
  expect(
    overviewClearance.lastControlBottom,
    JSON.stringify(overviewClearance),
  ).not.toBeNull();
  expect(
    overviewClearance.lastControlBottom!,
    JSON.stringify(overviewClearance),
  ).toBeLessThanOrEqual(overviewClearance.navTop);

  const moreButton = navigation.getByRole("button", { name: "More" });
  await moreButton.focus();
  await expect(moreButton).toBeFocused();
  await moreButton.click();
  const drawer = page.getByRole("dialog", { name: "Space sections" });
  await expect(drawer).toBeVisible();
  if (screenshotRoot) {
    await page.screenshot({
      path: path.join(
        screenshotRoot,
        "after",
        "space-mobile-navigation-open__390x844.png",
      ),
    });
  }
  const overlayOrder = await page.evaluate(() => ({
    nav: Number(
      getComputedStyle(document.querySelector(".mobile-bottom-nav")!).zIndex,
    ),
    overlay: Number(
      getComputedStyle(document.querySelector(".mobile-sheet-backdrop")!)
        .zIndex,
    ),
  }));
  expect(overlayOrder.overlay).toBeGreaterThan(overlayOrder.nav);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  phase2Measurements.push({
    route: "/spaces/demo",
    state: "drawer-layer",
    ...overlayOrder,
  });

  await page.goto("/spaces/demo?tab=sponsors", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator(".space-content-area")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 480 });
  const shortMetrics = await expectNoHorizontalPageOverflow(page);
  const shortPageClearance = await readBottomClearance();
  phase2Measurements.push({
    route: "/spaces/demo?tab=sponsors",
    state: "short-page-bottom",
    ...shortMetrics,
    ...shortPageClearance,
  });
  expect(
    shortPageClearance.lastControlBottom,
    JSON.stringify(shortPageClearance),
  ).not.toBeNull();
  expect(
    shortPageClearance.lastControlBottom!,
    JSON.stringify(shortPageClearance),
  ).toBeLessThanOrEqual(shortPageClearance.navTop);
  if (screenshotRoot) {
    await page.screenshot({
      path: path.join(screenshotRoot, "after", "space-short-page__390x480.png"),
    });
  }

  await page.goto("/spaces/demo?tab=chat", { waitUntil: "domcontentloaded" });
  const composer = page.locator(".chat-composer-input").first();
  await expect(composer).toBeVisible();
  await composer.focus();
  await expect(composer).toBeFocused();
  await composer.scrollIntoViewIfNeeded();
  const focusedControl = await composer.boundingBox();
  const navTop = await navigation.boundingBox().then((box) => box?.y ?? 0);
  phase2Measurements.push({
    route: "/spaces/demo?tab=chat",
    state: "focused-composer",
    viewportWidth: 390,
    viewportHeight: 480,
    controlTop: focusedControl?.y,
    controlBottom: focusedControl
      ? focusedControl.y + focusedControl.height
      : null,
    navTop,
  });
  expect(focusedControl).not.toBeNull();
  expect(focusedControl!.y + focusedControl!.height).toBeLessThanOrEqual(
    navTop,
  );
  if (screenshotRoot) {
    await page.screenshot({
      path: path.join(
        screenshotRoot,
        "after",
        "space-chat-focused__390x480.png",
      ),
    });
  }

  if (screenshotRoot) {
    writeFileSync(
      path.join(screenshotRoot, "after-layout.json"),
      JSON.stringify(phase2Measurements, null, 2),
    );
  }
});
