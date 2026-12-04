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
  { name: "home", path: "/", source: "local app" },
  { name: "discover", path: "/discover", source: "live API when available" },
  {
    name: "space-overview",
    path: "/spaces/demo",
    source: "labeled fictional demo",
  },
  {
    name: "space-navigation",
    path: "/spaces/demo?tab=chat",
    source: "labeled fictional demo",
  },
  {
    name: "event-os",
    path: "/spaces/demo?tab=event&event_section=schedule",
    source: "labeled fictional demo; live API when available",
  },
  {
    name: "public-event-details",
    path: "/events/garden-workshop",
    source: "live API when available; no response mocked",
  },
  {
    name: "organizer-management",
    path: "/events/manage/baseline",
    source: "signed-out state; no session created",
  },
  {
    name: "my-plans-tickets",
    path: "/plans",
    source: "signed-out state; no session created",
  },
  {
    name: "quickdrop",
    path: "/drop",
    source: "landing view; no pairing created",
  },
  {
    name: "projector",
    path: "/spaces/demo/projector",
    source: "live API when available; no response mocked",
  },
] as const;

type DiagnosticSet = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  badResponses: string[];
};

async function waitForAppReady(page: import("@playwright/test").Page) {
  // The dev server returns SSR before its client bundle has hydrated.
  await page
    .waitForLoadState("networkidle", { timeout: 4_000 })
    .catch(() => {});
  await page.waitForTimeout(200);
}

test("Capture Mosaic UI baseline screenshots and interaction notes", async ({
  page,
}) => {
  test.setTimeout(360_000);

  const outputDirectory = path.resolve(
    process.env.MOSAIC_BASELINE_DIR || "test-results/ui-baseline",
  );
  await mkdir(outputDirectory, { recursive: true });

  let activeDiagnostics: DiagnosticSet | undefined;
  page.on("console", (message) => {
    if (message.type() === "error")
      activeDiagnostics?.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) =>
    activeDiagnostics?.pageErrors.push(error.message),
  );
  page.on("requestfailed", (request) => {
    activeDiagnostics?.failedRequests.push(
      `${request.method()} ${request.url()} — ${request.failure()?.errorText || "request failed"}`,
    );
  });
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
      const diagnostics: DiagnosticSet = {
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
        source: route.source,
        viewport: {
          name: viewport.name,
          width: viewport.width,
          height: viewport.height,
        },
        screenshot: filename,
        navigation: "ok",
      };
      try {
        const response = await page.goto(route.path, {
          waitUntil: "domcontentloaded",
          timeout: 25_000,
        });
        result.httpStatus = response?.status() ?? null;
        await waitForAppReady(page);
        result.finalUrl = page.url();
        result.title = await page.title();
        result.headings = await page.locator("h1").allTextContents();
        result.documentWidth = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        result.viewportWidth = await page.evaluate(
          () => document.documentElement.clientWidth,
        );
        await page.screenshot({
          path: path.join(outputDirectory, filename),
          fullPage: true,
          animations: "disabled",
        });
      } catch (error) {
        result.navigation = "failed";
        result.navigationError =
          error instanceof Error ? error.message : String(error);
        result.screenshot = null;
      }

      result.diagnostics = diagnostics;
      screenshots.push(result);
    }
  }

  const interactions: Array<Record<string, unknown>> = [];
  const recordInteraction = async (
    name: string,
    action: () => Promise<Record<string, unknown> | void>,
  ) => {
    try {
      interactions.push({ name, outcome: "recorded", details: await action() });
    } catch (error) {
      interactions.push({
        name,
        outcome: "error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  await recordInteraction("home hover and keyboard focus", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForAppReady(page);
    const discoverLink = page.getByRole("link", { name: "Discover" });
    await discoverLink.hover();
    const hoverStyle = await discoverLink.evaluate((element) => {
      const style = getComputedStyle(element);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      return element instanceof HTMLElement
        ? {
            tag: element.tagName,
            label: element.getAttribute("aria-label"),
            text: element.innerText,
          }
        : null;
    });
    return { hoverStyle, keyboardFocusedElement: focused };
  });

  await recordInteraction(
    "sign-in dialog and registration validation",
    async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await waitForAppReady(page);
      await page.getByRole("button", { name: "Sign in" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Welcome back" });
      await expect(dialog).toBeVisible();
      await page.getByRole("button", { name: "Register" }).click();
      const registrationDialog = page.getByRole("dialog", {
        name: "Create an account",
      });
      await expect(registrationDialog).toBeVisible();
      const validation = await registrationDialog
        .locator("form")
        .evaluate((form) => {
          const fields = Array.from(
            form.querySelectorAll<HTMLInputElement>("input"),
          );
          return {
            formValidWhenEmpty: (form as HTMLFormElement).checkValidity(),
            requiredFields: fields
              .filter((field) => field.required)
              .map((field) => ({
                type: field.type,
                name: field.name,
                label: field.labels?.[0]?.innerText ?? "",
              })),
          };
        });
      await page.screenshot({
        path: path.join(
          outputDirectory,
          "home-registration-validation__1440x900.png",
        ),
        fullPage: true,
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      const stillOpen = await page.getByRole("dialog").count();
      await page.getByRole("button", { name: "Close dialog" }).click();
      return { validation, escapeKeyClosedDialog: stillOpen === 0 };
    },
  );

  await recordInteraction(
    "space active navigation and mobile drawer",
    async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/spaces/demo?tab=chat", {
        waitUntil: "domcontentloaded",
      });
      await waitForAppReady(page);
      await expect(
        page.getByRole("button", { name: /^Chat(?:\s+\d+\s+messages)?$/, exact: false }),
      ).toHaveAttribute("aria-current", "page");
      await page.getByRole("button", { name: "More" }).click();
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();
      await page.waitForTimeout(100);
      await page.screenshot({
        path: path.join(
          outputDirectory,
          "space-mobile-navigation-open__390x844.png",
        ),
        fullPage: true,
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      return {
        activeChatTab: true,
        drawerOpened: true,
        escapeKeyClosedDrawer: true,
      };
    },
  );

  await recordInteraction("Event OS mobile section selector", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/spaces/demo?tab=event&event_section=schedule", {
      waitUntil: "domcontentloaded",
    });
    await waitForAppReady(page);
    const selector = page.getByRole("combobox", {
      name: "Event OS section",
    });
    await expect(selector).toBeVisible();
    const selectedBefore = await selector.inputValue();
    await selector.selectOption("overview");
    const selectedAfter = await selector.inputValue();
    const finalUrl = page.url();
    await page.screenshot({
      path: path.join(
        outputDirectory,
        "event-os-mobile-section-selector__390x844.png",
      ),
      fullPage: true,
      animations: "disabled",
    });
    return { selectedBefore, selectedAfter, finalUrl };
  });

  await recordInteraction(
    "discover live search and error or empty state",
    async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/discover", { waitUntil: "domcontentloaded" });
      await waitForAppReady(page);
      const search = page.getByLabel("Search public Events");
      await expect(search).toBeVisible();
      await search.fill("mosaic baseline inspection");
      await page.getByRole("button", { name: "Search Events" }).click();
      await page.waitForTimeout(1500);
      const alert = await page.getByRole("alert").allTextContents();
      const status = await page.getByRole("status").allTextContents();
      const empty = await page
        .getByText(/No public Events|No Events found/i)
        .allTextContents();
      await page.screenshot({
        path: path.join(
          outputDirectory,
          "discover-search-result__1440x900.png",
        ),
        fullPage: true,
        animations: "disabled",
      });
      return { requestUsedLiveAPI: true, alert, status, emptyState: empty };
    },
  );

  await recordInteraction(
    "space navigation group keyboard disclosure",
    async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/spaces/demo", { waitUntil: "domcontentloaded" });
      await waitForAppReady(page);
      const group = page.getByRole("button", { name: "Core Space" });
      await expect(group).toBeVisible();
      const before = await group.getAttribute("aria-expanded");
      await group.focus();
      await page.keyboard.press("Enter");
      const after = await group.getAttribute("aria-expanded");
      return { before, after, keyboardOperable: before !== after };
    },
  );

  const report = {
    createdAt: new Date().toISOString(),
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
    outputDirectory,
    viewportCount: viewports.length,
    routeCount: routes.length,
    screenshots,
    interactions,
    limitations: [
      "No API responses, users, or auth sessions are mocked or created by this baseline workflow.",
      "Routes that require a running API or registered account are recorded in their actual unavailable or signed-out state.",
    ],
  };
  await writeFile(
    path.join(outputDirectory, "baseline-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );

  const screenshotRows = screenshots.map((item) => {
    const viewport = item.viewport as { width: number; height: number };
    return `| ${item.route} | ${viewport.width} × ${viewport.height} | ${item.httpStatus ?? "navigation failed"} | ${item.screenshot ?? "not captured"} |`;
  });
  const markdown = [
    "# Mosaic UI Baseline",
    "",
    `Captured: ${report.createdAt}`,
    `Base URL: ${report.baseURL}`,
    "",
    "This report records unmocked browser visits. Backend-dependent routes show the current local environment’s state.",
    "",
    "## Route screenshots",
    "",
    "| Route | Viewport | HTTP | Screenshot |",
    "| --- | ---: | ---: | --- |",
    ...screenshotRows,
    "",
    "## Interactions",
    "",
    ...interactions.map(
      (item) =>
        `- ${item.outcome}: ${item.name}${item.error ? ` — ${item.error}` : ""}`,
    ),
    "",
    "Detailed console, page, request, and HTTP diagnostics are in `baseline-report.json`.",
  ].join("\n");
  await writeFile(
    path.join(outputDirectory, "README.md"),
    `${markdown}\n`,
    "utf8",
  );
});
