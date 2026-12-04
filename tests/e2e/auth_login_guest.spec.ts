import { test, expect } from "@playwright/test";

test.describe("Authentication Flows: Guest and Login", () => {
  const timestamp = Date.now();
  const testEmail = `registered-${timestamp}@example.com`;
  const testPassword = "Password1234!";
  const testDisplayName = `Registered Member ${timestamp}`;
  const guestDisplayName = `Guest Scout ${timestamp}`;

  test("Guest sign-in, session persistence, and sign-out", async ({ page }) => {
    // 1. Visit homepage unauthenticated
    await page.goto("/");
    await expect(page).toHaveTitle(/Mosaic/i);

    const signInBtn = page.getByRole("button", { name: /sign in/i });
    await expect(signInBtn).toBeVisible();

    // 2. Open Auth modal (with hydration-safe retry)
    const authDialog = page.getByRole("dialog", { name: /welcome back|sign in|join as guest/i });
    for (let i = 0; i < 4; i++) {
      await signInBtn.click();
      if (await authDialog.isVisible({ timeout: 1000 }).catch(() => false)) break;
      await page.waitForTimeout(500);
    }
    await expect(authDialog).toBeVisible({ timeout: 5000 });

    // 3. Switch to Guest tab
    const guestTab = page.getByRole("button", { name: /^guest$/i });
    await expect(guestTab).toBeVisible();
    await guestTab.click();

    // Verify modal header updates
    await expect(page.getByRole("heading", { name: /join as guest/i })).toBeVisible();

    // 4. Fill guest display name
    const nameInput = page.getByPlaceholder(/asha kumar/i);
    await expect(nameInput).toBeVisible();
    await nameInput.fill(guestDisplayName);

    // 5. Submit guest form
    const continueBtn = page.getByRole("button", { name: /continue to mosaic/i });
    await expect(continueBtn).toBeVisible();
    await continueBtn.click();

    // 6. Verify modal closes and header displays guest name
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(guestDisplayName).first()).toBeVisible({ timeout: 10000 });

    // 7. Open account menu and verify details
    const accountSummary = page.getByLabel("Profile and account menu");
    await expect(accountSummary).toBeVisible();
    await accountSummary.click();
    await expect(page.getByText(guestDisplayName).first()).toBeVisible();

    // 8. Reload page to verify session persistence
    await page.reload();
    await expect(page.getByText(guestDisplayName).first()).toBeVisible({ timeout: 10000 });

    // 9. Sign out
    await page.getByLabel("Profile and account menu").click();
    const signOutBtn = page.getByRole("button", { name: /sign out/i });
    await expect(signOutBtn).toBeVisible();
    await signOutBtn.click();

    // 10. Verify returned to unauthenticated state
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(guestDisplayName)).toBeHidden();
  });

  test("User registration, incorrect login error, successful login, and session persistence", async ({ page }) => {
    // 1. Visit homepage
    await page.goto("/");

    // 2. Register a new user
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.getByRole("button", { name: /^register$/i }).click();

    await page.getByPlaceholder(/asha kumar/i).fill(testDisplayName);
    await page.getByPlaceholder(/you@example\.com/i).fill(testEmail);
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByRole("button", { name: /create account/i }).click();

    // Verify registered and signed in
    await expect(page.getByText(testDisplayName).first()).toBeVisible({ timeout: 10000 });

    // 3. Sign out to test login
    await page.getByLabel("Profile and account menu").click();
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 10000 });

    // 4. Test wrong credentials
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();

    await page.getByPlaceholder(/you@example\.com/i).fill(testEmail);
    await page.getByLabel(/^password$/i).fill("WrongPassword999!");
    await page.getByRole("dialog").locator('button[type="submit"]').click();

    // Verify error message is rendered
    const errorAlert = page.getByRole("dialog").getByRole("alert");
    await expect(errorAlert).toBeVisible({ timeout: 10000 });
    await expect(errorAlert).toContainText(/invalid email or password/i);

    // 5. Test valid credentials
    await page.getByLabel(/^password$/i).fill(testPassword);
    await page.getByRole("dialog").locator('button[type="submit"]').click();

    // Verify modal closes and user is authenticated
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 10000 });
    await expect(page.getByText(testDisplayName).first()).toBeVisible({ timeout: 10000 });

    // 6. Verify account menu shows user email
    await page.getByLabel("Profile and account menu").click();
    await expect(page.getByText(testEmail)).toBeVisible();

    // 7. Verify session persists across page reload
    await page.reload();
    await expect(page.getByText(testDisplayName).first()).toBeVisible({ timeout: 10000 });
  });
});
