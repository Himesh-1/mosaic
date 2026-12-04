import { expect, test, type Page } from "@playwright/test";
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

const schedule = [
  {
    id: "phase7-fixture-complete",
    space_id: "demo",
    title: "Welcome & route briefing",
    description: "Review the trail conditions and agree on the morning plan.",
    start_time: "2026-11-11T08:00:00+05:30",
    end_time: "2026-11-11T08:30:00+05:30",
    timezone: "Asia/Kolkata",
    venue_name: "Old Town Lodge",
    venue_address: "Fort Road, Leh",
    organizer_id: "demo-host",
    status: "completed",
    rsvp_enabled: false,
    rsvp_summary: { going: 0, maybe: 0, not_going: 0, total: 0 },
    my_rsvp: null,
    version: 1,
    created_by: "demo-host",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-11T08:30:00Z",
  },
  {
    id: "phase7-fixture-hike",
    space_id: "demo",
    title: "Sunrise walk to Shanti Stupa",
    description: "Bring a warm layer and water for the uphill path.",
    start_time: "2026-11-13T06:15:00+05:30",
    end_time: "2026-11-13T08:00:00+05:30",
    timezone: "Asia/Kolkata",
    venue_name: "Lodge entrance",
    venue_address: "Fort Road, Leh",
    organizer_id: "demo-user-2",
    status: "scheduled",
    rsvp_enabled: true,
    rsvp_summary: { going: 3, maybe: 1, not_going: 0, total: 4 },
    my_rsvp: "going",
    version: 1,
    created_by: "demo-user-2",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
  },
  {
    id: "phase7-fixture-lunch",
    space_id: "demo",
    title: "Lunch and gear check",
    description: "Confirm water, layers, and the return pickup time.",
    start_time: "2026-11-13T12:30:00+05:30",
    end_time: "2026-11-13T13:30:00+05:30",
    timezone: "Asia/Kolkata",
    venue_name: "Market Square Café",
    venue_address: "Main Bazaar, Leh",
    organizer_id: "demo-host",
    status: "scheduled",
    rsvp_enabled: true,
    rsvp_summary: { going: 2, maybe: 1, not_going: 1, total: 4 },
    my_rsvp: "maybe",
    version: 1,
    created_by: "demo-host",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
  },
];

const itinerary = [
  {
    id: "phase7-fixture-stop-1",
    space_id: "demo",
    day_number: 1,
    order_index: 0,
    title: "Arrive in Leh",
    destination: "Kushok Bakula Rimpochee Airport",
    address: "Leh Airport Road, Leh",
    arrival_time: "2026-11-12T09:20:00+05:30",
    departure_time: "2026-11-12T10:15:00+05:30",
    transport_mode: "flight",
    notes: "Maya will coordinate the shared taxi pickup.",
    version: 1,
    created_by: "demo-host",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
  },
  {
    id: "phase7-fixture-stop-2",
    space_id: "demo",
    day_number: 1,
    order_index: 1,
    title: "Check in and rest",
    destination: "Old Town Lodge",
    address: "Fort Road, Leh",
    arrival_time: "2026-11-12T11:00:00+05:30",
    departure_time: null,
    transport_mode: "car",
    notes: null,
    version: 1,
    created_by: "demo-host",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
  },
  {
    id: "phase7-fixture-stop-3",
    space_id: "demo",
    day_number: 2,
    order_index: 0,
    title: "Shanti Stupa walk",
    destination: "Shanti Stupa trail entrance",
    address: "Changspa, Leh",
    arrival_time: "2026-11-13T06:15:00+05:30",
    departure_time: "2026-11-13T08:00:00+05:30",
    transport_mode: "walk",
    notes: "Meet at the lodge entrance before sunrise.",
    version: 1,
    created_by: "demo-user-2",
    created_at: "2026-11-10T10:00:00Z",
    updated_at: "2026-11-10T10:00:00Z",
  },
];

async function mockEventOSFixtures(page: Page) {
  await page.route("**/api/v1/spaces/demo/event/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const data: Record<string, unknown> = {
      "/event/overview": {
        space_id: "demo",
        title: "Alpine Summit Expedition 2026",
        template: "trip",
        status: "active",
        member_count: 4,
        next_schedule_item: schedule[1],
        today_schedule_count: 0,
        pending_tasks_count: 1,
        completed_tasks_count: 2,
        pending_decisions_count: 1,
        meeting_points_count: 0,
        active_location_shares_count: 0,
      },
      "/event/schedule": schedule,
      "/event/itinerary": itinerary,
      "/event/expenses/summary": {
        space_id: "demo",
        currency: "INR",
        total_expenses_minor: 0,
        balances: [],
        suggested_settlements: [],
        expenses: [],
      },
      "/event/meeting-points": [],
      "/event/location/active": [],
      "/event/check-ins": [],
      "/event/emergency": {
        space_id: "demo",
        space_title: "Alpine Summit Expedition 2026",
        template: "trip",
        primary_meeting_points: [],
        essential_contacts: [],
        upcoming_schedule: schedule.slice(1),
        emergency_notes: [],
        last_synced_at: "2026-11-12T00:00:00Z",
      },
      "/event/recap": {
        space_id: "demo",
        title: "Alpine Summit Expedition 2026",
        template: "trip",
        status: "active",
        total_schedule_items: schedule.length,
        completed_tasks: [],
        recorded_decisions: [],
        total_media_count: 0,
        total_expenses_minor: 0,
        currency: "INR",
        recap_generated_at: "2026-11-12T00:00:00Z",
      },
    };
    const body = Object.entries(data).find(([suffix]) =>
      pathname.endsWith(suffix),
    )?.[1];
    if (body === undefined) {
      await route.fulfill({ status: 404, body: "Not found" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

test("capture Space Events and Event OS baseline evidence", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const outputDirectory = path.resolve(
    process.env.MOSAIC_PHASE7_OUTPUT ||
      "C:/Users/himes/.codex/visualizations/2026/10/23/01a169bf-820c-7852-96a4-c80fc0efbdee/mosaic-ui-refinement-phase7/before",
  );
  await mkdir(outputDirectory, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
  });

  const captures: Array<Record<string, unknown>> = [];
  const diagnostics: Record<string, string[]> = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    badResponses: [],
  };
  page.on("console", (message) => {
    if (message.type() === "error")
      diagnostics.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
  page.on("requestfailed", (request) => {
    diagnostics.failedRequests.push(
      `${request.method()} ${request.url()} — ${request.failure()?.errorText || "request failed"}`,
    );
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      diagnostics.badResponses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
  });

  await mockEventOSFixtures(page);
  const captureFixture = async (
    section: "overview" | "schedule" | "itinerary",
    viewport: (typeof viewports)[number],
    screenshotName: string,
  ) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    const sectionQuery =
      section === "overview" ? "" : `&event_section=${section}`;
    const route = `/spaces/demo?tab=event${sectionQuery}`;
    const currentUrl = new URL(page.url());
    const currentRoute = `${currentUrl.pathname}${currentUrl.search}`;
    const response =
      currentRoute === route
        ? null
        : await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".event-loading-inline")).toBeHidden({
      timeout: 15_000,
    });
    const heading =
      section === "schedule"
        ? "Schedule"
        : section === "itinerary"
          ? "Itinerary"
          : "Upcoming Milestones";
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await page.waitForTimeout(150);
    const measurements = await page.evaluate(() => {
      const rect = (selector: string) => {
        const node = document.querySelector(selector);
        if (!(node instanceof HTMLElement)) return null;
        const box = node.getBoundingClientRect();
        return {
          top: Math.round(box.top),
          right: Math.round(box.right),
          bottom: Math.round(box.bottom),
          width: Math.round(box.width),
        };
      };
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        documentHeight: document.documentElement.scrollHeight,
        eventOS: rect(".event-os-container"),
        sectionSelector: rect(".event-os-mobile-section-picker"),
        bottomNavigation: rect(".mobile-bottom-nav"),
      };
    });
    expect(measurements.documentWidth).toBeLessThanOrEqual(
      measurements.viewportWidth,
    );
    if (section !== "overview" && viewport.width <= 390) {
      const bottomClearance = await page.evaluate(
        async (currentSection: "schedule" | "itinerary") => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(null)),
          );
          const lastItem = document.querySelector(
            currentSection === "schedule"
              ? ".event-os-schedule-item:last-child"
              : ".event-itinerary-stop:last-child",
          );
          const bottomNavigation = document.querySelector(".mobile-bottom-nav");
          if (
            !(lastItem instanceof HTMLElement) ||
            !(bottomNavigation instanceof HTMLElement)
          ) {
            return null;
          }
          return {
            lastItemBottom: Math.round(lastItem.getBoundingClientRect().bottom),
            navigationTop: Math.round(
              bottomNavigation.getBoundingClientRect().top,
            ),
          };
        },
        section,
      );
      expect(bottomClearance).not.toBeNull();
      expect(bottomClearance!.lastItemBottom).toBeLessThanOrEqual(
        bottomClearance!.navigationTop,
      );
      captures.push({
        route: `demo-fixture-${section}-bottom-clearance`,
        viewport,
        measurements: bottomClearance,
        evidence: `last ${section} item can scroll fully above fixed mobile navigation`,
      });
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.screenshot({
      path: path.join(outputDirectory, screenshotName),
      fullPage: true,
      animations: "disabled",
    });
    captures.push({
      route: `demo-fixture-${section}`,
      evidence:
        "Playwright-only fictional schedule and itinerary responses; no backend records or users modified",
      viewport,
      httpStatus: response?.status() ?? 200,
      screenshot: screenshotName,
      measurements,
    });
  };

  for (const viewport of viewports) {
    await captureFixture(
      "schedule",
      viewport,
      `space-events-schedule__${viewport.width}x${viewport.height}.png`,
    );
    await captureFixture(
      "itinerary",
      viewport,
      `space-events-itinerary__${viewport.width}x${viewport.height}.png`,
    );
  }
  for (const viewport of [viewports[0], viewports[4]]) {
    await captureFixture(
      "overview",
      viewport,
      `event-os-overview__${viewport.width}x${viewport.height}.png`,
    );
  }

  const interactions: Array<Record<string, unknown>> = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/spaces/demo?tab=event&event_section=schedule");
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(page.getByText("Organized by Jordan (Navigator)")).toBeVisible();
  await expect(page.getByText("GMT+5:30").first()).toBeVisible();
  await expect(page.getByText("Sunrise walk to Shanti Stupa")).toBeVisible();
  const scheduleCard = page
    .locator(".event-os-schedule-item")
    .filter({ hasText: "Sunrise walk to Shanti Stupa" });
  const defaultCardShadow = await scheduleCard.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  await scheduleCard.hover();
  const hoverCardShadow = await scheduleCard.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  expect(hoverCardShadow).not.toBe(defaultCardShadow);
  interactions.push({
    interaction: "desktop schedule card hover",
    defaultShadow: defaultCardShadow,
    hoverShadow: hoverCardShadow,
    visibleChange: true,
  });
  await page.mouse.move(0, 0);
  const eventNavigation = page.getByRole("navigation", {
    name: "Event sections",
  });
  const itineraryButton = eventNavigation.getByRole("button", {
    name: "Itinerary (3)",
  });
  await itineraryButton.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(itineraryButton).toBeFocused();
  const keyboardFocusStyle = await itineraryButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
    };
  });
  expect(keyboardFocusStyle.outlineWidth).toBe("3px");
  expect(keyboardFocusStyle.outlineStyle).not.toBe("none");
  interactions.push({
    interaction: "desktop section keyboard focus",
    focused: await itineraryButton.evaluate(
      (element) => document.activeElement === element,
    ),
    outline: keyboardFocusStyle,
  });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/event_section=itinerary/);
  await expect(page.getByRole("heading", { name: "Itinerary" })).toBeVisible();
  await expect(page.getByText("Arrive 9:20 AM")).toBeVisible();
  await expect(
    page.getByText("Maya will coordinate the shared taxi pickup."),
  ).toBeVisible();
  interactions.push({
    interaction: "desktop section selection",
    activeSection: "itinerary",
    displayedContent: "Trip Itinerary",
    browserHistory: "covered by event_os_navigation regression test",
  });

  await page.goto("/spaces/demo?tab=event&event_section=schedule");
  await page.getByRole("button", { name: "Add Activity" }).focus();
  await page.keyboard.press("Enter");
  const scheduleTitle = page.getByLabel("Activity title Required");
  await expect(scheduleTitle).toBeVisible();
  await expect(scheduleTitle).toBeFocused();
  const focusAfterOpen = await page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement
      ? {
          tag: active.tagName,
          id: active.id,
          label: active.getAttribute("aria-label"),
        }
      : null;
  });
  const scheduleDescription = page.getByLabel("Description (Optional)");
  await page.keyboard.press("Tab");
  await expect(scheduleDescription).toBeFocused();
  interactions.push({
    interaction: "schedule form keyboard access",
    inlineFormOpened: true,
    activityTitleLabel: await scheduleTitle.getAttribute("id"),
    focusAfterOpen,
    titleFocusedAfterOpen: true,
    TabMovesToDescription: true,
    dialogUsed: false,
    submitted: false,
  });
  await page.screenshot({
    path: path.join(outputDirectory, "schedule-create-form__1440x900.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Add Activity" }),
  ).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/spaces/demo?tab=event&event_section=itinerary");
  await page.getByRole("button", { name: "Add Stop" }).focus();
  await page.keyboard.press("Enter");
  const itineraryTitle = page.getByLabel("Stop title Required");
  await expect(itineraryTitle).toBeVisible();
  await expect(itineraryTitle).toBeFocused();
  const itineraryFocusAfterOpen = await page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement
      ? {
          tag: active.tagName,
          id: active.id,
          label: active.getAttribute("aria-label"),
        }
      : null;
  });
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Destination / address Required")).toBeFocused();
  interactions.push({
    interaction: "itinerary form keyboard access",
    inlineFormOpened: true,
    stopTitleVisible: true,
    focusAfterOpen: itineraryFocusAfterOpen,
    titleFocusedAfterOpen: true,
    TabMovesToDestination: true,
    dialogUsed: false,
    submitted: false,
  });
  await page.screenshot({
    path: path.join(outputDirectory, "itinerary-create-form__390x844.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Add Stop" })).toBeFocused();

  const unmocked: Array<Record<string, unknown>> = [];
  for (const viewport of [viewports[0], viewports[4]]) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    const response = await page.goto(
      "/spaces/phase7-unmocked-inspection?tab=event&event_section=schedule",
      { waitUntil: "domcontentloaded" },
    );
    await page.waitForTimeout(1200);
    const filename = `space-events-unmocked__${viewport.width}x${viewport.height}.png`;
    await page.screenshot({
      path: path.join(outputDirectory, filename),
      fullPage: true,
      animations: "disabled",
    });
    unmocked.push({
      path: "/spaces/phase7-unmocked-inspection?tab=event&event_section=schedule",
      viewport,
      httpStatus: response?.status() ?? null,
      screenshot: filename,
      evidence: "unmocked application route using a non-existent Space ID",
    });
  }

  await writeFile(
    path.join(outputDirectory, "phase7-capture-report.json"),
    JSON.stringify(
      {
        outputDirectory,
        fixtureDescription:
          "The capture spec intercepts only /api/v1/spaces/demo/event/* with fictional test-only schedule and itinerary responses.",
        captures,
        interactions,
        unmocked,
        diagnostics,
        notes: [
          "No real Space data, users, or API mutation endpoints were used.",
          "Space Events are private Event OS schedule artifacts; public /discover and public Event flows are not involved.",
        ],
      },
      null,
      2,
    ),
  );
});
