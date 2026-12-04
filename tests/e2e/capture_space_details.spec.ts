import { test, expect } from "@playwright/test";
import * as path from "path";

test.use({
  baseURL: "http://localhost:3000",
  viewport: { width: 1440, height: 900 },
});

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/report/screenshots");

test.describe("Mosaic Detailed Space Features Screenshots", () => {
  test("Capture Space sections & interactions", async ({ page }) => {
    test.setTimeout(120000);

    // Disable onboarding tour
    await page.addInitScript(() => {
      localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
      localStorage.setItem("mosaic_tour_completed_demo", "true");
    });

    // 1. Space Home / Overview
    await page.goto("/spaces/demo?tab=home");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "13_space_home_overview.png"),
    });

    // 2. Space Chat
    await page.goto("/spaces/demo?tab=chat");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "14_space_chat_timeline.png"),
    });

    // 3. Space Polls, Decisions & Checklists
    await page.goto("/spaces/demo?tab=organize");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "18_space_polls_and_checklists.png"),
    });

    // 4. Space Gallery & Media Uploads
    await page.goto("/spaces/demo?tab=gallery");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "20_space_media_gallery.png"),
    });

    // 5. Space People & Invitations
    await page.goto("/spaces/demo?tab=people");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "21_space_members_management.png"),
    });

    // 6. Space Event OS
    await page.goto("/spaces/demo?tab=event");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "30_space_event_os_schedule.png"),
    });

    // 7. Space Logistics: Food Runs & Bill Splitting
    await page.goto("/spaces/demo?tab=bills");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "31_space_bill_splitting.png"),
    });

    // 8. Space Trivia & GameMesh
    await page.goto("/spaces/demo?tab=trivia");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "32_space_trivia_game.png"),
    });

    // 9. Space Sponsors & Booths
    await page.goto("/spaces/demo?tab=sponsors");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "33_space_sponsors_booths.png"),
    });

    // 10. Mobile Space Overview
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/spaces/demo?tab=home");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "29_space_mobile_overview.png"),
    });

    // 11. Mobile Space Chat
    await page.goto("/spaces/demo?tab=chat");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "34_space_mobile_chat.png"),
    });

    console.log("Detailed Space screenshots captured successfully!");
  });
});
