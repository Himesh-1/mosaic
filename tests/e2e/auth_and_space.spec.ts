import { test, expect } from "@playwright/test";

test.describe("Mosaic End-to-End Space Experience", () => {
  const testEmail = `user-${Date.now()}@example.com`;
  const spaceTitle = `Mountain Hike ${Date.now()}`;

  test("should register, create a space, and navigate the space shell", async ({
    page,
  }) => {
    // 1. Visit homepage
    await page.goto("/");
    await expect(page).toHaveTitle(/Mosaic/i);

    // 2. Open Auth modal and Register
    const signInBtn = page.getByRole("button", { name: /sign in/i });
    if (await signInBtn.isVisible()) {
      await signInBtn.click();
      const switchToRegister = page.getByRole("button", {
        name: /^register$/i,
      });
      if (await switchToRegister.isVisible()) {
        await switchToRegister.click();
      }

      await page.getByPlaceholder(/asha kumar/i).fill("Alice Host");
      await page.getByPlaceholder(/you@example\.com/i).fill(testEmail);
      await page.getByLabel(/^password$/i).fill("Password1234!");
      await page.getByRole("button", { name: /create account/i }).click();

      // Verify header shows user name
      await expect(page.getByText("Alice Host").first()).toBeVisible({ timeout: 5000 });
    }

    // 3. Create a new Space
    await page
      .getByRole("button", { name: /create.*space/i })
      .first()
      .click();
    await page.getByLabel(/space name/i).fill(spaceTitle);
    await page
      .getByRole("button", { name: /create.*space/i })
      .last()
      .click();

    // 4. Verify redirected to Space detail view
    await expect(page.getByRole("heading", { name: spaceTitle, exact: true })).toBeVisible({
      timeout: 15000,
    });

    const dismissInviteModal = async () => {
      const closeBtn = page.getByRole("button", { name: /close dialog/i });
      try {
        await closeBtn.waitFor({ state: "visible", timeout: 3000 });
        await closeBtn.click();
        await closeBtn.waitFor({ state: "hidden", timeout: 3000 });
      } catch {
        // Modal was not displayed
      }
    };

    await dismissInviteModal();

    const openTab = async (groupName: string | RegExp, itemName: string | RegExp) => {
      const groupBtn = page.getByRole("button", { name: groupName });
      if (await groupBtn.first().isVisible()) {
        const isExpanded = await groupBtn.first().getAttribute("aria-expanded");
        if (isExpanded !== "true") {
          await groupBtn.first().click();
        }
      }
      const itemBtn = page.getByRole("button", { name: itemName });
      await itemBtn.first().click();
    };

    // 5. Navigate the grouped Space sections (More on narrow viewports).
    await openTab(/core space/i, /^Channels & Chat(?: \d+ items)?$/i);
    await dismissInviteModal();
    await expect(
      page.getByPlaceholder(/(write|type) a message/i),
    ).toBeVisible();
    await expect(page).toHaveURL(/tab=chat/);
    await page.reload();
    await dismissInviteModal();
    await expect(
      page.getByPlaceholder(/(write|type) a message/i),
    ).toBeVisible();

    await openTab(/core space/i, /media gallery/i);
    await expect(page.getByText(/shared gallery/i)).toBeVisible();

    await openTab(/core space/i, /polls & tasks/i);
    await expect(page.getByText(/decisions & organization/i)).toBeVisible();

    await openTab(/core space/i, /members & directory/i);
    await expect(page.getByText(/space members/i)).toBeVisible();
  });
});
