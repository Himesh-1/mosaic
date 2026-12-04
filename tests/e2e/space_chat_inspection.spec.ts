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

type Diagnostics = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  badResponses: string[];
};

test("Capture Space chat and collaboration evidence", async ({ page }) => {
  test.setTimeout(180_000);

  const outputDirectory = path.resolve(
    process.env.MOSAIC_PHASE6_DIR ||
      "C:/Users/himes/.codex/visualizations/2026/10/23/01a169bf-820c-7852-96a4-c80fc0efbdee/mosaic-ui-refinement-phase6/before",
  );
  await mkdir(outputDirectory, { recursive: true });

  const captures: Array<Record<string, unknown>> = [];
  await page.addInitScript(() => {
    localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
  });
  let activeDiagnostics: Diagnostics | undefined;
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
    if (response.status() >= 400) {
      activeDiagnostics?.badResponses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });

  const waitForHydration = async () => {
    await page
      .waitForLoadState("networkidle", { timeout: 3_000 })
      .catch(() => {});
    await page.waitForTimeout(200);
  };

  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    for (const route of [
      {
        name: "chat-demo-fixture",
        url: "/spaces/demo?tab=chat",
        selector: ".chat-tab-container",
      },
      {
        name: "organize-demo-fixture",
        url: "/spaces/demo?tab=organize",
        selector: ".organize-tab-content",
      },
    ]) {
      const diagnostics: Diagnostics = {
        consoleErrors: [],
        pageErrors: [],
        failedRequests: [],
        badResponses: [],
      };
      activeDiagnostics = diagnostics;
      const response = await page.goto(route.url, {
        waitUntil: "domcontentloaded",
        timeout: 25_000,
      });
      await waitForHydration();
      await expect(page.locator(route.selector)).toBeVisible();
      const dimensions = await page.evaluate(() => {
        const box = (selector: string) => {
          const element = document.querySelector(selector);
          if (!(element instanceof HTMLElement)) return null;
          const rect = element.getBoundingClientRect();
          return {
            top: Math.round(rect.top),
            height: Math.round(rect.height),
            bottom: Math.round(rect.bottom),
            scrollHeight: element.scrollHeight,
          };
        };
        return {
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: document.documentElement.clientWidth,
          documentHeight: document.documentElement.scrollHeight,
          viewportHeight: document.documentElement.clientHeight,
          bodyWidth: document.body.scrollWidth,
          spaceHeader: box(".space-header"),
          spaceInfo: box(".space-info-card"),
          contentArea: box(".space-content-area"),
          chat: box(".chat-tab-container"),
          composer: box(".chat-composer-container"),
          mobileNavigation: box(".mobile-bottom-nav"),
        };
      });
      expect(dimensions.documentWidth).toBeLessThanOrEqual(
        dimensions.viewportWidth,
      );
      const filename = `${route.name}__${viewport.width}x${viewport.height}.png`;
      await page.screenshot({
        path: path.join(outputDirectory, filename),
        fullPage: true,
        animations: "disabled",
      });
      captures.push({
        route: route.name,
        url: route.url,
        evidence:
          "existing fictional demo fixture; no API responses or users mocked",
        viewport,
        httpStatus: response?.status() ?? null,
        screenshot: filename,
        dimensions,
        diagnostics,
      });
    }
  }

  const interactionNotes: Array<Record<string, unknown>> = [];
  activeDiagnostics = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    badResponses: [],
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/spaces/demo?tab=chat", { waitUntil: "domcontentloaded" });
  await waitForHydration();
  const composer = page.locator(".chat-composer-input");
  await composer.focus();
  interactionNotes.push({
    interaction: "composer keyboard focus",
    focused: await composer.evaluate((el) => document.activeElement === el),
    tagName: await composer.evaluate((el) => el.tagName),
    accessibleLabel: await composer.getAttribute("aria-label"),
    accessibleDescription: await page
      .locator(`#${await composer.getAttribute("aria-describedby")}`)
      .textContent(),
    placeholder: await composer.getAttribute("placeholder"),
  });
  await composer.fill(
    "Trail update: the north ridge looks clear.\nBring a warm layer for the early start.",
  );
  interactionNotes.push({
    interaction: "multiline composer draft",
    renderedHeight: await composer.evaluate((el) =>
      Math.round(el.getBoundingClientRect().height),
    ),
    sentMessage: false,
  });
  await page.screenshot({
    path: path.join(
      outputDirectory,
      "chat-composer-multiline-draft__1440x900.png",
    ),
    fullPage: true,
    animations: "disabled",
  });
  await composer.fill("");

  const firstMessage = page.locator(".chat-message-row").first();
  await firstMessage.hover();
  const replyButton = page.getByTitle("Reply").first();
  await replyButton.focus();
  await expect(firstMessage.locator(".chat-actions-menu")).toHaveCSS(
    "opacity",
    "1",
  );
  interactionNotes.push({
    interaction: "message action keyboard focus",
    actionVisible: await replyButton.evaluate(
      (el) => getComputedStyle(el.closest(".chat-actions-menu")!).opacity,
    ),
    accessibleLabel: await replyButton.getAttribute("aria-label"),
  });
  await replyButton.click();
  await expect(page.getByText(/Replying to/)).toBeVisible();
  await page.screenshot({
    path: path.join(outputDirectory, "chat-reply-composer__1440x900.png"),
    fullPage: true,
    animations: "disabled",
  });
  interactionNotes.push({
    interaction: "reply state",
    visible: true,
    sentMessage: false,
  });
  await page.getByRole("button", { name: "Cancel reply" }).click();

  const attachmentButton = page.getByRole("button", {
    name: "Attach photo or media",
  });
  await attachmentButton.click();
  const uploadDialog = page.getByRole("dialog", {
    name: "Upload Photos & Files",
  });
  await expect(uploadDialog).toBeVisible();
  const closeUploadDialog = uploadDialog.getByRole("button", {
    name: "Close dialog",
  });
  await expect(closeUploadDialog).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(closeUploadDialog).toBeFocused();
  await expect(
    uploadDialog.getByRole("button", { name: "Upload to Space" }),
  ).toBeDisabled();
  await page.screenshot({
    path: path.join(outputDirectory, "chat-attachment-dialog__1440x900.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(uploadDialog).toHaveCount(0);
  await expect(attachmentButton).toBeFocused();
  interactionNotes.push({
    interaction: "attachment dialog keyboard dismissal and focus restoration",
    opened: true,
    initialFocus: "Close dialog",
    tabStayedInDialog: true,
    escapeDismissed: true,
    focusReturnedToOpener: true,
    selectedFile: false,
    uploadStarted: false,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/spaces/demo?tab=chat", { waitUntil: "domcontentloaded" });
  await waitForHydration();
  await page.getByRole("button", { name: "More" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await page.screenshot({
    path: path.join(
      outputDirectory,
      "chat-mobile-space-navigation-open__390x844.png",
    ),
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  interactionNotes.push({
    interaction: "mobile Space navigation drawer",
    opened: true,
    escapeDismissed: (await page.getByRole("dialog").count()) === 0,
  });
  const mobileComposer = page.locator(".chat-composer-input");
  await mobileComposer.focus();
  const mobileFocusLayout = await page.evaluate(() => {
    const composer = document.querySelector(".chat-composer-input");
    const navigation = document.querySelector(".mobile-bottom-nav");
    if (
      !(composer instanceof HTMLElement) ||
      !(navigation instanceof HTMLElement)
    ) {
      return null;
    }
    const composerBounds = composer.getBoundingClientRect();
    const navigationBounds = navigation.getBoundingClientRect();
    return {
      composerFocused: document.activeElement === composer,
      composerVisibleInViewport:
        composerBounds.top >= 0 && composerBounds.bottom <= window.innerHeight,
      composerAboveFixedNavigation:
        composerBounds.bottom <= navigationBounds.top,
    };
  });
  interactionNotes.push({
    interaction: "mobile composer focus and fixed navigation",
    ...mobileFocusLayout,
    virtualKeyboardSimulated: false,
  });
  await page.screenshot({
    path: path.join(
      outputDirectory,
      "chat-mobile-composer-focused__390x844.png",
    ),
    fullPage: true,
    animations: "disabled",
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/spaces/demo?tab=organize", {
    waitUntil: "domcontentloaded",
  });
  await waitForHydration();
  const pollOption = page.getByRole("button", { name: /High Timberline Pass/ });
  await expect(pollOption).toHaveAttribute("aria-pressed", "false");
  await pollOption.click();
  await expect(pollOption).toContainText("20%");
  const pollSelectionState = await pollOption.getAttribute("aria-pressed");
  await page.screenshot({
    path: path.join(outputDirectory, "organize-poll-selected__1440x900.png"),
    fullPage: true,
    animations: "disabled",
  });
  interactionNotes.push({
    interaction: "fictional demo poll selection",
    voteResultUpdated: true,
    selectedStateAriaPressed: pollSelectionState,
    limitation:
      "The demo route does not pass its demo-guest ID to PollCard, so it cannot mark the local vote as selected.",
    usedProductionData: false,
  });

  const checklistItem = page.getByRole("button", {
    name: /Bear-resistant food canisters/,
  });
  const checklistProgress = page.getByRole("progressbar", {
    name: "Backcountry Essentials & Safety progress",
  });
  await expect(checklistItem).toHaveAttribute("aria-pressed", "false");
  await expect(checklistProgress).toHaveAttribute("aria-valuenow", "2");
  await checklistItem.click();
  await expect(checklistItem).toHaveAttribute("aria-pressed", "true");
  await expect(checklistProgress).toHaveAttribute("aria-valuenow", "3");
  await page.screenshot({
    path: path.join(
      outputDirectory,
      "organize-checklist-progress-updated__1440x900.png",
    ),
    fullPage: true,
    animations: "disabled",
  });
  interactionNotes.push({
    interaction: "fictional demo checklist completion",
    checkedStateUpdated: true,
    progressUpdatedFrom: 2,
    progressUpdatedTo: 3,
    usedProductionData: false,
  });

  const unmockedVisits: Array<Record<string, unknown>> = [];
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    const diagnostics: Diagnostics = {
      consoleErrors: [],
      pageErrors: [],
      failedRequests: [],
      badResponses: [],
    };
    activeDiagnostics = diagnostics;
    const response = await page.goto(
      "/spaces/phase6-unmocked-inspection?tab=chat",
      {
        waitUntil: "domcontentloaded",
        timeout: 25_000,
      },
    );
    await waitForHydration();
    await page
      .getByRole("heading", { name: "Access Denied or Space Not Found" })
      .waitFor({ timeout: 15_000 })
      .catch(() => {});
    const filename = `chat-unmocked-api-state__${viewport.width}x${viewport.height}.png`;
    await page.screenshot({
      path: path.join(outputDirectory, filename),
      fullPage: true,
      animations: "disabled",
    });
    unmockedVisits.push({
      path: "/spaces/phase6-unmocked-inspection?tab=chat",
      viewport,
      evidence:
        "unmocked application route; no authentication or authorization bypass",
      httpStatus: response?.status() ?? null,
      screenshot: filename,
      visibleError:
        (await page
          .getByRole("heading", { name: "Access Denied or Space Not Found" })
          .count()) > 0,
      diagnostics,
    });
  }

  const report = {
    createdAt: new Date().toISOString(),
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
    outputDirectory,
    captures,
    interactionNotes,
    unmockedVisits,
    notes: [
      "Demo screenshots show existing fictional fixture data from /spaces/demo and are labeled as fixture evidence.",
      "Unmocked visits use a non-existent Space identifier and preserve the application's real API-backed loading/error behavior.",
      "No messages were sent and no fixture records were changed by this capture workflow.",
    ],
  };
  const reportName =
    path.basename(outputDirectory) === "after"
      ? "after-report.json"
      : "before-report.json";
  await writeFile(
    path.join(outputDirectory, reportName),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );
});
