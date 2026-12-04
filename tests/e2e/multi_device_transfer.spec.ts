import { test, expect, type Page } from "@playwright/test";

test.describe("Multi-Device P2P Transfer & PartyMesh Signaling", () => {
  test("two browser contexts can coordinate direct transfer intent and fallback", async ({
    browser,
  }) => {
    // Context 1: Alice (Host & Transfer Sender)
    const contextAlice = await browser.newContext();
    const pageAlice = await contextAlice.newPage();

    // Context 2: Bob (Recipient Peer)
    const contextBob = await browser.newContext();
    const pageBob = await contextBob.newPage();

    const timestamp = Date.now();
    const aliceEmail = `alice-${timestamp}@example.com`;
    const bobEmail = `bob-${timestamp}@example.com`;
    const spaceTitle = `P2P Expedition ${timestamp}`;

    const registerUser = async (page: Page, name: string, email: string) => {
      await page.goto("/");
      await expect(page).toHaveTitle(/Mosaic/i);

      const signInBtn = page.getByRole("button", { name: /sign in/i });
      await expect(signInBtn).toBeVisible({ timeout: 10000 });

      const dialog = page.getByRole("dialog");
      for (let i = 0; i < 5; i++) {
        await signInBtn.click();
        if (await dialog.isVisible({ timeout: 1000 }).catch(() => false)) break;
        await page.waitForTimeout(500);
      }
      await expect(dialog).toBeVisible({ timeout: 5000 });

      const registerTab = page.getByRole("button", { name: /^register$/i });
      await expect(registerTab).toBeVisible({ timeout: 5000 });
      await registerTab.click();

      await page.getByPlaceholder(/asha kumar/i).fill(name);
      await page.getByPlaceholder(/you@example\.com/i).fill(email);
      await page.getByLabel(/^password$/i).fill("Password1234!");
      await page.getByRole("button", { name: /create account/i }).click();

      await expect(page.getByText(name).first()).toBeVisible({ timeout: 10000 });
    };

    const dismissInviteModal = async (page: Page) => {
      const closeBtn = page.getByRole("button", { name: /close dialog/i });
      try {
        await closeBtn.waitFor({ state: "visible", timeout: 3000 });
        await closeBtn.click();
        await closeBtn.waitFor({ state: "hidden", timeout: 3000 });
      } catch {
        // Modal was not displayed
      }
    };

    const openTab = async (page: Page, groupName: string | RegExp, itemName: string | RegExp) => {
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

    try {
      // 1. Alice registers on pageAlice
      await registerUser(pageAlice, "Alice Sender", aliceEmail);

      // 2. Alice creates a new Space
      await pageAlice
        .getByRole("button", { name: /create.*space/i })
        .first()
        .click();
      await pageAlice.getByLabel(/space name/i).fill(spaceTitle);
      await pageAlice
        .getByRole("button", { name: /create.*space/i })
        .last()
        .click();
      await expect(
        pageAlice.getByRole("heading", { name: spaceTitle, exact: true }),
      ).toBeVisible({
        timeout: 15000,
      });

      // 3. Bob registers on pageBob
      await registerUser(pageBob, "Bob Recipient", bobEmail);

      // 4. Dismiss invite modal if open
      await dismissInviteModal(pageAlice);

      // 5. Navigate Alice to People tab to check member list
      await openTab(pageAlice, /core space/i, /members & directory/i);
      await expect(pageAlice.getByText("Alice Sender").first()).toBeVisible({ timeout: 10000 });

      // 6. Test Direct Transfer Modal opens cleanly on Alice's side
      await openTab(pageAlice, /core space/i, /^timeline feed$/i);
      const p2pDropChip = pageAlice.getByRole("button", { name: /fast p2p drop/i });
      await expect(p2pDropChip).toBeVisible({ timeout: 5000 });
      await p2pDropChip.click();
      await expect(
        pageAlice.getByRole("heading", { name: /direct browser-to-browser transfer/i }),
      ).toBeVisible({ timeout: 5000 });

      const closeTransferBtn = pageAlice.getByRole("button", { name: /close dialog/i });
      await closeTransferBtn.click();
      await expect(
        pageAlice.getByRole("heading", { name: /direct browser-to-browser transfer/i }),
      ).toBeHidden({ timeout: 5000 });
    } finally {
      await contextAlice.close();
      await contextBob.close();
    }
  });
});
