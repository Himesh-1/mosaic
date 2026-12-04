import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function mockEventOSRequests(page: Page, failScheduleUntilRetry = false) {
  let allowScheduleRecovery = !failScheduleUntilRetry;
  await page.route("**/api/v1/spaces/demo/event/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/event/schedule") && !allowScheduleRecovery) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
      return;
    }
    const responses: Record<string, unknown> = {
      "/event/overview": {
        space_id: "demo",
        title: "Demo Gathering",
        template: "gathering",
        status: "active",
        member_count: 2,
        next_schedule_item: null,
        today_schedule_count: 0,
        pending_tasks_count: 1,
        completed_tasks_count: 0,
        pending_decisions_count: 0,
        meeting_points_count: 0,
        active_location_shares_count: 0,
      },
      "/event/schedule": [],
      "/event/itinerary": [],
      "/event/expenses/summary": {
        space_id: "demo",
        currency: "USD",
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
        space_title: "Demo Gathering",
        template: "gathering",
        primary_meeting_points: [],
        essential_contacts: [],
        upcoming_schedule: [],
        emergency_notes: [],
        last_synced_at: new Date().toISOString(),
      },
      "/event/recap": {
        space_id: "demo",
        title: "Demo Gathering",
        template: "gathering",
        status: "active",
        total_schedule_items: 0,
        completed_tasks: [],
        recorded_decisions: [],
        total_media_count: 0,
        total_expenses_minor: 0,
        currency: "USD",
        recap_generated_at: new Date().toISOString(),
      },
    };
    const response = Object.entries(responses).find(([suffix]) =>
      path.endsWith(suffix),
    )?.[1];
    if (response === undefined) {
      await route.fulfill({ status: 404, body: "Not found" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(response),
    });
  });
  return {
    recoverSchedule: () => {
      allowScheduleRecovery = true;
    },
  };
}

test.describe("Event OS navigation", () => {
  test("retains an unfinished schedule form across Space navigation and URL history", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript(() =>
      localStorage.setItem("mosaic_tour_completed_demo_guest", "true"),
    );
    await mockEventOSRequests(page);
    await page.goto("/spaces/demo?tab=event&keep=1");

    const eventSections = page.getByRole("navigation", {
      name: "Event sections",
    });
    await eventSections.getByRole("button", { name: /^Schedule/ }).click();
    await expect(page).toHaveURL(/event_section=schedule/);
    await expect(page).toHaveURL(/keep=1/);
    await page.getByRole("button", { name: "Add Activity" }).click();
    const titleField = page.getByPlaceholder(
      "e.g. Morning Briefing, Sunset Hike",
    );
    await titleField.fill("Arrival and welcome");

    const spaceNav = page.getByRole("navigation", { name: "Space sections" });
    const coreGroup = spaceNav.getByRole("button", {
      name: "Core Space",
    });
    if ((await coreGroup.getAttribute("aria-expanded")) !== "true")
      await coreGroup.click();
    await spaceNav
      .getByRole("button", { name: /^Channels & Chat(?: \d+ items)?$/ })
      .click();
    await expect(page).toHaveURL(/tab=chat/);
    await expect(page).toHaveURL(/event_section=schedule/);

    const stageGroup = spaceNav.getByRole("button", {
      name: "Stage & Event OS",
    });
    if ((await stageGroup.getAttribute("aria-expanded")) !== "true")
      await stageGroup.click();
    await spaceNav.getByRole("button", { name: "Event OS & Passes" }).click();
    await expect(page).toHaveURL(/tab=event/);
    await expect(
      page.getByPlaceholder("e.g. Morning Briefing, Sunset Hike"),
    ).toHaveValue("Arrival and welcome");

    await page.reload();
    await expect(page).toHaveURL(/event_section=schedule/);
    await expect(
      eventSections.getByRole("button", { name: /^Schedule/ }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("uses a compact selector on phones and stays within narrow viewports", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("mosaic_tour_completed_demo_guest", "true"),
    );
    await mockEventOSRequests(page);
    await page.goto("/spaces/demo?tab=event&event_section=places");

    for (const width of [320, 360, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      if (width < 768) {
        await expect(
          page.getByRole("combobox", { name: "Event OS section" }),
        ).toBeVisible();
        await expect(
          page.getByRole("navigation", { name: "Event sections" }),
        ).toBeHidden();
      } else {
        await expect(
          page.getByRole("navigation", { name: "Event sections" }),
        ).toBeVisible();
      }
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(
        scrollWidth,
        `Event OS should fit a ${width}px viewport`,
      ).toBeLessThanOrEqual(width);
    }

    await page.setViewportSize({ width: 360, height: 820 });
    const sectionPicker = page.getByRole("combobox", {
      name: "Event OS section",
    });
    await sectionPicker.selectOption("schedule");
    await expect(sectionPicker).toHaveValue("schedule");
    await expect(
      page.getByRole("heading", { name: "Schedule", exact: true }),
    ).toBeVisible();
    await sectionPicker.focus();
    await page.keyboard.press("ArrowDown");
    await expect(sectionPicker).toHaveValue("itinerary");
    await expect(page).toHaveURL(/event_section=itinerary/);
    await expect(
      page.getByRole("heading", { name: "Itinerary", exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/event_section=schedule/);
    await expect(sectionPicker).toHaveValue("schedule");
    await expect(
      page.getByRole("heading", { name: "Schedule", exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/event_section=places/);
    await expect(sectionPicker).toHaveValue("places");
    await expect(
      page.getByRole("heading", { name: "Meeting Points & Rally Spots" }),
    ).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/event_section=schedule/);
    await expect(sectionPicker).toHaveValue("schedule");
    await expect(
      page.getByRole("heading", { name: "Schedule", exact: true }),
    ).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/event_section=itinerary/);
    await expect(sectionPicker).toHaveValue("itinerary");
    await expect(
      page.getByRole("heading", { name: "Itinerary", exact: true }),
    ).toBeVisible();
  });

  test("shows a section error instead of an empty schedule and can retry", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript(() =>
      localStorage.setItem("mosaic_tour_completed_demo_guest", "true"),
    );
    const fixture = await mockEventOSRequests(page, true);
    await page.goto("/spaces/demo?tab=event&event_section=schedule");

    const sectionError = page.locator(".event-load-error");
    await expect(sectionError).toContainText("could not be loaded");
    await expect(page.getByText("No scheduled activities yet")).toBeHidden();
    fixture.recoverSchedule();
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(sectionError).toBeHidden();
    await expect(page.getByText("No scheduled activities yet")).toBeVisible();
  });
});
