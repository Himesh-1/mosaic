import { expect, test } from "@playwright/test";

test.describe("Space navigation", () => {
  test("keeps grouped desktop destinations in URL history and refresh", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() =>
      localStorage.setItem("mosaic_tour_completed_demo_guest", "true"),
    );
    await page.goto("/spaces/demo?tab=home&keep=1");

    const nav = page.getByRole("navigation", { name: "Space sections" });
    await nav.getByRole("button", { name: "Party Games" }).click();

    await expect(page).toHaveURL(/tab=games/);
    await expect(page).toHaveURL(/keep=1/);
    await expect(nav.getByRole("button", { name: "Party Games" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.reload();
    await expect(page).toHaveURL(/tab=games/);
    await expect(nav.getByRole("button", { name: "Party Games" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.goBack();
    await expect(page).toHaveURL(/tab=home/);
    await page.goForward();
    await expect(page).toHaveURL(/tab=games/);

    await page.goto("/spaces/demo?tab=not-a-space-tab&keep=1");
    await expect(page).toHaveURL(/keep=1/);
    await expect(page).not.toHaveURL(/tab=/);
    await expect(nav.getByRole("button", { name: "Timeline Feed" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    const destinations = [
      ["Channels & Chat", "chat"],
      ["Media Gallery", "gallery"],
      ["Polls & Tasks", "organize"],
      ["Members & Directory", "people"],
      ["Event OS & Passes", "event"],
      ["Group Tab & Bills", "bills"],
      ["Food Runs", "foodrun"],
      ["Party Games", "games"],
      ["Memory Highlights", "intelligence"],
    ] as const;

    for (const [label, tab] of destinations) {
      const itemName = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s+\\d+\\s+items)?$`);
      await nav.getByRole("button", { name: itemName }).click();
      await expect(page).toHaveURL(new RegExp(`[?&]tab=${tab}(?:&|$)`));
      await expect(
        nav.getByRole("button", { name: itemName }),
      ).toHaveAttribute("aria-current", "page");
    }

    await expect(nav.getByRole("link", { name: "QuickDrop" })).toHaveAttribute(
      "href",
      "/drop",
    );
    await expect(
      nav.getByRole("link", { name: "Stage projector" }),
    ).toHaveAttribute("href", "/spaces/demo/projector");
  });

  test("keeps mobile More grouped and avoids horizontal overflow at narrow widths", async ({
    page,
  }) => {
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 780 });
      await page.addInitScript(() =>
        localStorage.setItem("mosaic_tour_completed_demo_guest", "true"),
      );
      await page.goto("/spaces/demo?tab=home");

      const bottomNav = page.getByRole("navigation", {
        name: "Space navigation",
      });
      await expect(
        bottomNav.getByRole("button", { name: "More" }),
      ).toBeVisible();
      await bottomNav.getByRole("button", { name: "More" }).click();

      const drawer = page.getByRole("dialog", { name: "Space sections" });
      await drawer
        .getByRole("button", { name: /^Channels & Chat(?:\s+\d+\s+items)?$/ })
        .click();
      await expect(page).toHaveURL(/tab=chat/);
      await expect(
        bottomNav.getByRole("button", { name: /^Chat(?:\s+\d+\s+messages)?$/ }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        bottomNav.getByRole("button", { name: "More" }),
      ).not.toHaveClass(/\bactive\b/);

      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(
        scrollWidth,
        `page should fit a ${width}px viewport`,
      ).toBeLessThanOrEqual(width);
    }
  });

  test("keeps tablet navigation compact and the page within the viewport", async ({
    page,
  }) => {
    for (const width of [768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/spaces/demo?tab=home");
      await expect(
        page.getByRole("navigation", { name: "Space sections" }),
      ).toBeVisible();

      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(
        scrollWidth,
        `page should fit a ${width}px viewport`,
      ).toBeLessThanOrEqual(width);
    }
  });
});
