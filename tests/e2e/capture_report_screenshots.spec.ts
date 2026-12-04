import { test, expect } from "@playwright/test";
import * as path from "path";

test.use({
  baseURL: "http://localhost:3000",
  viewport: { width: 1440, height: 900 },
});

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/report/screenshots");

test.describe("Mosaic Documentation Screenshot Capture", () => {
  test("Capture full application walkthrough", async ({ page, context }) => {
    test.setTimeout(180000);

    // 1. Landing Page (Desktop)
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01_landing_page_desktop.png"),
      fullPage: false,
    });

    // 1b. Landing Page (Mobile Viewport)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02_landing_page_mobile.png"),
      fullPage: false,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Authentication Modal - Sign In & Guest
    const signInBtn = page.getByRole("button", { name: /sign in/i }).first();
    if (await signInBtn.isVisible()) {
      await signInBtn.click();
      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "03_auth_modal_signin.png"),
      });

      // Switch to Guest Tab
      const guestTab = page.getByRole("button", { name: /^guest$/i });
      if (await guestTab.isVisible()) {
        await guestTab.click();
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "04_auth_modal_guest.png"),
        });

        // Sign in as Guest
        const guestInput = page.getByPlaceholder(/asha kumar/i);
        if (await guestInput.isVisible()) {
          await guestInput.fill("Project Auditor");
          const continueBtn = page.getByRole("button", { name: /continue to mosaic/i });
          await continueBtn.click();
          await page.waitForTimeout(1500);
        }
      }
    }

    // 3. User Profile
    await page.goto("/profile");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05_user_profile.png"),
    });

    // 4. Discover Page (Desktop)
    await page.goto("/discover");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06_discover_events_desktop.png"),
    });

    // 4b. Discover Page (Mobile)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07_discover_events_mobile.png"),
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 5. Public Event Details & Registration
    await page.goto("/events/mosaic-tech-summit");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "08_public_event_details_desktop.png"),
    });

    // 5b. Public Event Details Mobile
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "09_public_event_details_mobile.png"),
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 6. Event Creation Page
    await page.goto("/events/create");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "10_event_creation_form.png"),
    });

    // 7. Space Directory / Home Spaces List
    await page.goto("/spaces");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "11_spaces_directory.png"),
    });

    // 8. Space Creation Flow
    await page.goto("/create");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "12_space_creation_page.png"),
    });

    // 9. Personal Space (Ladakh Trip)
    await page.goto("/spaces/ladakh-trip-718e");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "13_space_personal_timeline.png"),
    });

    // 10. Event Space (HackFest 2026)
    await page.goto("/spaces/hackfest-2026-a815");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "14_space_event_hackfest.png"),
    });

    // 11. Team Space (QuickDrop #1270)
    await page.goto("/spaces/quickdrop-1270-4bde");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "15_space_team_quickdrop.png"),
    });

    // 12. Community Space (Sponsorship Demo Space)
    await page.goto("/spaces/sponsorship-demo-space-dc51");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "16_space_community_demo.png"),
    });

    // 13. Completed Space (Mosaic Feature Tour)
    await page.goto("/spaces/mosaic-feature-tour-a8e8");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "17_space_completed_read_only.png"),
    });

    // 14. Space Collaboration Tabs (Polls & Checklists in HackFest 2026)
    await page.goto("/spaces/hackfest-2026-a815");
    await page.waitForLoadState("networkidle");

    // Look for filter or tab buttons: Polls, Checklists, Media, Members
    const pollFilter = page.getByRole("button", { name: /polls|poll/i }).first();
    if (await pollFilter.isVisible()) {
      await pollFilter.click();
      await page.waitForTimeout(600);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "18_space_polls_view.png"),
      });
    }

    const checklistFilter = page.getByRole("button", { name: /checklist|checklists/i }).first();
    if (await checklistFilter.isVisible()) {
      await checklistFilter.click();
      await page.waitForTimeout(600);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "19_space_checklists_view.png"),
      });
    }

    const mediaFilter = page.getByRole("button", { name: /media|photos|gallery/i }).first();
    if (await mediaFilter.isVisible()) {
      await mediaFilter.click();
      await page.waitForTimeout(600);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "20_space_media_gallery.png"),
      });
    }

    const membersTab = page.getByRole("button", { name: /members/i }).first();
    if (await membersTab.isVisible()) {
      await membersTab.click();
      await page.waitForTimeout(600);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "21_space_members_panel.png"),
      });
    }

    // 15. Space Live View / Projector View
    await page.goto("/spaces/hackfest-2026-a815/live");
    await page.waitForTimeout(1000);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "22_space_live_view.png"),
    });

    await page.goto("/spaces/hackfest-2026-a815/projector");
    await page.waitForTimeout(1000);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "23_space_projector_mode.png"),
    });

    // 16. Fast P2P Direct File Transfer (Drop Page)
    await page.goto("/drop");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "24_p2p_direct_drop_desktop.png"),
    });

    // P2P Drop Mobile
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "25_p2p_direct_drop_mobile.png"),
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 17. Feed & Social Community Posts
    await page.goto("/feed");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "26_community_feed.png"),
    });

    // 18. Messages / Conversations
    await page.goto("/messages");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "27_direct_messages_overview.png"),
    });

    // 19. My Plans / Registered Events
    await page.goto("/plans");
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "28_attendee_my_plans.png"),
    });

    // 20. Mobile Space Timeline
    await page.goto("/spaces/hackfest-2026-a815");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "29_space_timeline_mobile.png"),
    });

    console.log("Screenshots captured successfully!");
  });
});
