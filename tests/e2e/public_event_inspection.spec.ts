import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "tablet", width: 1024, height: 768 },
  { name: "compact-tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
  { name: "compact-mobile", width: 360, height: 800 },
] as const;

const routes = [
  {
    name: "discover",
    path: "/discover",
    terminalState:
      ".discover-results .public-event-state--error, .discover-results h3",
  },
  {
    name: "public-event-details",
    path: "/events/garden-workshop",
    terminalState: ".public-event-state--error h1",
  },
] as const;

type Diagnostics = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  badResponses: string[];
};

async function waitForTerminalState(
  page: import("@playwright/test").Page,
  selector: string,
) {
  await page
    .locator(selector)
    .first()
    .waitFor({
      state: "visible",
      timeout: 12_000,
    })
    .catch(() => {});
}

test("Capture unmocked Discover and public Event states at all target viewports", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const outputDirectory = path.resolve(
    process.env.MOSAIC_PUBLIC_EVENT_CAPTURE_DIR ||
      "test-results/public-event-inspection",
  );
  await mkdir(outputDirectory, { recursive: true });

  let activeDiagnostics: Diagnostics | undefined;
  page.on("console", (message) => {
    if (message.type() === "error")
      activeDiagnostics?.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) =>
    activeDiagnostics?.pageErrors.push(error.message),
  );
  page.on("requestfailed", (request) =>
    activeDiagnostics?.failedRequests.push(
      `${request.method()} ${request.url()} — ${request.failure()?.errorText || "request failed"}`,
    ),
  );
  page.on("response", (response) => {
    if (response.status() >= 400)
      activeDiagnostics?.badResponses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
  });

  const screenshots: Array<Record<string, unknown>> = [];
  for (const route of routes) {
    for (const viewport of viewports) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      const diagnostics: Diagnostics = {
        consoleErrors: [],
        pageErrors: [],
        failedRequests: [],
        badResponses: [],
      };
      activeDiagnostics = diagnostics;
      const filename = `${route.name}__${viewport.width}x${viewport.height}.png`;
      const result: Record<string, unknown> = {
        route: route.name,
        path: route.path,
        viewport: {
          name: viewport.name,
          width: viewport.width,
          height: viewport.height,
        },
        screenshot: filename,
      };

      try {
        const response = await page.goto(route.path, {
          waitUntil: "domcontentloaded",
          timeout: 25_000,
        });
        result.httpStatus = response?.status() ?? null;
        await waitForTerminalState(page, route.terminalState);
        result.finalUrl = page.url();
        result.headings = await page.locator("h1, h2").allTextContents();
        result.viewportWidth = await page.evaluate(
          () => document.documentElement.clientWidth,
        );
        result.documentWidth = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        result.terminalStateVisible =
          (await page.locator(route.terminalState).count()) > 0;
        await page.screenshot({
          path: path.join(outputDirectory, filename),
          fullPage: true,
          animations: "disabled",
        });
      } catch (error) {
        result.navigationError =
          error instanceof Error ? error.message : String(error);
        result.screenshot = null;
      }
      result.diagnostics = diagnostics;
      screenshots.push(result);
    }
  }

  const interactions: Array<Record<string, unknown>> = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await waitForTerminalState(page, routes[0].terminalState);
  const discoverLink = page.getByRole("link", {
    name: "Discover",
    exact: true,
  });
  const activeNavigation = {
    ariaCurrent: await discoverLink.getAttribute("aria-current"),
    className: await discoverLink.getAttribute("class"),
  };
  await discoverLink.hover();
  const hoverStyle = await discoverLink.evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, backgroundColor: style.backgroundColor };
  });

  const search = page.getByLabel("Search public Events");
  await search.focus();
  const searchFocus = await search.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      focused: document.activeElement === element,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      wrapperOutlineWidth: getComputedStyle(element.parentElement!)
        .outlineWidth,
    };
  });
  await search.fill("community garden");
  await page.getByLabel("When").selectOption("past");
  await page.getByRole("button", { name: "Search Events" }).click();
  await waitForTerminalState(page, routes[0].terminalState);
  const filteredHeading = await page
    .locator(".discover-results h2")
    .textContent();
  const appliedSearchValue = await search.inputValue();
  const appliedTimeframe = await page.getByLabel("When").inputValue();
  const clearButton = page.getByRole("button", { name: "Clear filters" }).first();
  const clearButtonVisible = await clearButton.isVisible();
  await page.screenshot({
    path: path.join(outputDirectory, "discover-filtered-state__1440x900.png"),
    fullPage: true,
    animations: "disabled",
  });
  await clearButton.click();
  await waitForTerminalState(page, routes[0].terminalState);
  interactions.push({
    name: "Discover active navigation, hover, focus, search, and timeframe filter",
    outcome: "recorded",
    details: {
      activeNavigation,
      hoverStyle,
      searchFocus,
      appliedSearchValue,
      appliedTimeframe,
      filteredHeading,
      clearButtonVisible,
      clearRestoredSearch: (await search.inputValue()) === "",
      clearRestoredTimeframe:
        (await page.getByLabel("When").inputValue()) === "upcoming",
      heading: await page.locator(".discover-results h2").textContent(),
      state: await page
        .locator(".discover-results .public-event-state")
        .allTextContents(),
    },
  });
  await page.goto("/events/garden-workshop", {
    waitUntil: "domcontentloaded",
  });
  await waitForTerminalState(page, routes[1].terminalState);
  const signInButton = page.getByRole("button", { name: "Sign in" }).first();
  await signInButton.click();
  const signInDialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(signInDialog).toBeVisible();
  const initialFocus = await page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement
      ? { label: active.getAttribute("aria-label"), text: active.innerText }
      : null;
  });
  await page.screenshot({
    path: path.join(
      outputDirectory,
      "public-event-sign-in-dialog__1440x900.png",
    ),
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Shift+Tab");
  const shiftTabWrapped = await signInDialog.evaluate((dialog) =>
    dialog.contains(document.activeElement),
  );
  await page.keyboard.press("Tab");
  const tabWrappedToFirst = await page
    .getByRole("button", { name: "Close dialog" })
    .evaluate((button) => document.activeElement === button);
  await page.keyboard.press("Escape");
  await expect(signInDialog).toHaveCount(0);
  await expect(signInButton).toBeFocused();
  const focusReturned = await signInButton.evaluate(
    (button) => document.activeElement === button,
  );
  interactions.push({
    name: "Public Event sign-in dialog keyboard focus, Escape, and restoration",
    outcome: "recorded",
    details: {
      initialFocus,
      shiftTabWrapped,
      tabWrappedToFirst,
      focusReturned,
    },
  });

  let eventDetailRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/events/by-slug/garden-workshop"))
      eventDetailRequests += 1;
  });
  const requestsBeforeRetry = eventDetailRequests;
  await page.getByRole("button", { name: "Retry" }).click();
  await waitForTerminalState(page, routes[1].terminalState);
  expect(eventDetailRequests).toBeGreaterThan(requestsBeforeRetry);
  const retryState = await page
    .locator(".public-event-state--error")
    .innerText();
  await page.getByRole("link", { name: "Browse public Events" }).click();
  await expect(page).toHaveURL(/\/discover$/);
  await waitForTerminalState(page, routes[0].terminalState);
  interactions.push({
    name: "Public Event retry and return to Discover",
    outcome: "recorded",
    details: {
      retryIssuedRequest: eventDetailRequests > requestsBeforeRetry,
      retryState,
      destination: new URL(page.url()).pathname,
    },
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await waitForTerminalState(page, routes[0].terminalState);
  const mobileNavigation = await page
    .getByRole("navigation")
    .first()
    .locator("a")
    .allTextContents();
  const mobileWidths = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  await page.screenshot({
    path: path.join(outputDirectory, "discover-mobile-navigation__390x844.png"),
    fullPage: true,
    animations: "disabled",
  });
  interactions.push({
    name: "Mobile public navigation and viewport fit",
    outcome: "recorded",
    details: { links: mobileNavigation, ...mobileWidths },
  });

  const report = {
    createdAt: new Date().toISOString(),
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
    outputDirectory,
    screenshots,
    interactions,
    dataPolicy:
      "No API responses, event records, users, or authentication sessions are mocked or created.",
    limitations: [
      "The local API was unavailable during capture, so event cards, empty results, registration, ticket selection, and organizer details could not load from real data.",
    ],
  };
  await writeFile(
    path.join(outputDirectory, "public-event-inspection.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );
});
