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

const bill = {
  id: "phase8-demo-bill",
  space_id: "demo",
  type: "bill_split",
  created_by: "demo-host",
  version: 1,
  status: "active",
  created_at: "2026-11-10T09:30:00Z",
  updated_at: "2026-11-10T09:30:00Z",
  creator: { id: "demo-host", display_name: "Maya (Expedition Lead)" },
  content: {
    title: "Mountain lodge group dinner",
    currency: "INR",
    items: [
      {
        id: "phase8-demo-item-1",
        name: "Shared thali and breads",
        price: 2480,
        assigned_user_ids: ["demo-user-2", "demo-user-3"],
      },
      {
        id: "phase8-demo-item-2",
        name: "Tea, coffee and bottled water for the morning hike",
        price: 960,
        assigned_user_ids: [],
      },
      {
        id: "phase8-demo-item-3",
        name: "Extra-long dessert name to check wrapping at narrow widths",
        price: 1250,
        assigned_user_ids: ["demo-guest"],
      },
    ],
    tax_amount: 234,
    tip_amount: 300,
    subtotal: 4690,
    total_amount: 5224,
    payer_id: "demo-host",
    payer_name: "Maya (Expedition Lead)",
    user_breakdowns: [
      {
        user_id: "demo-host",
        display_name: "Maya (Expedition Lead)",
        subtotal: 1300,
        tax_and_tip: 148,
        total_owed: 1448,
        paid: 5224,
        net_balance: 3776,
      },
      {
        user_id: "demo-user-2",
        display_name: "Jordan (Navigator)",
        subtotal: 1695,
        tax_and_tip: 43,
        total_owed: 1738,
        paid: 0,
        net_balance: -1738,
      },
      {
        user_id: "demo-user-3",
        display_name: "Alex (Photographer)",
        subtotal: 1695,
        tax_and_tip: 43,
        total_owed: 1738,
        paid: 0,
        net_balance: -1738,
      },
      {
        user_id: "demo-guest",
        display_name: "You (Explorer Guest)",
        subtotal: 0,
        tax_and_tip: 0,
        total_owed: 300,
        paid: 0,
        net_balance: -300,
      },
    ],
    settlements: [
      {
        from_user_id: "demo-user-2",
        from_user_name: "Jordan (Navigator)",
        to_user_id: "demo-host",
        to_user_name: "Maya (Expedition Lead)",
        amount: 17.38,
        is_settled: false,
      },
      {
        from_user_id: "demo-user-3",
        from_user_name: "Alex (Photographer)",
        to_user_id: "demo-host",
        to_user_name: "Maya (Expedition Lead)",
        amount: 17.38,
        is_settled: true,
      },
    ],
  },
};

const foodRun = {
  id: "phase8-demo-food-run",
  space_id: "demo",
  type: "food_run",
  created_by: "demo-host",
  version: 1,
  status: "active",
  created_at: "2026-11-12T04:00:00Z",
  updated_at: "2026-11-12T04:00:00Z",
  creator: { id: "demo-host", display_name: "Maya (Expedition Lead)" },
  content: {
    destination: "Mountain Leaf Café",
    window_minutes: 30,
    expires_at: "2027-11-12T06:00:00Z",
    notes: "Please add your drink before we leave for the trail.",
    is_closed: false,
    items: [
      {
        id: "phase8-demo-order-1",
        user_id: "demo-user-2",
        user_name: "Jordan (Navigator)",
        item_name: "Masala chai",
        customizations: "Less sugar, oat milk",
        estimated_price: 3.75,
        is_purchased: false,
        created_at: "2026-11-12T04:10:00Z",
      },
      {
        id: "phase8-demo-order-2",
        user_id: "demo-user-3",
        user_name: "Alex (Photographer)",
        item_name: "Filter coffee and a long description to test wrapping",
        customizations: "No sugar",
        estimated_price: 4.25,
        is_purchased: true,
        created_at: "2026-11-12T04:11:00Z",
      },
    ],
    total_estimated_cost: 8,
  },
};

const expenseSummary = {
  space_id: "demo",
  currency: "INR",
  total_expenses_minor: 186450,
  balances: [
    {
      user_id: "demo-host",
      user_name: "Maya (Expedition Lead)",
      total_paid_minor: 128000,
      total_owed_minor: 46613,
      net_balance_minor: 81387,
    },
    {
      user_id: "demo-user-2",
      user_name: "Jordan (Navigator)",
      total_paid_minor: 58450,
      total_owed_minor: 46612,
      net_balance_minor: 11838,
    },
    {
      user_id: "demo-user-3",
      user_name: "Alex (Photographer)",
      total_paid_minor: 0,
      total_owed_minor: 46613,
      net_balance_minor: -46613,
    },
    {
      user_id: "demo-guest",
      user_name: "You (Explorer Guest)",
      total_paid_minor: 0,
      total_owed_minor: 46612,
      net_balance_minor: -46612,
    },
  ],
  suggested_settlements: [
    {
      from_user_id: "demo-user-3",
      from_user_name: "Alex (Photographer)",
      to_user_id: "demo-host",
      to_user_name: "Maya (Expedition Lead)",
      amount_minor: 46613,
      currency: "INR",
    },
    {
      from_user_id: "demo-guest",
      from_user_name: "You (Explorer Guest)",
      to_user_id: "demo-host",
      to_user_name: "Maya (Expedition Lead)",
      amount_minor: 46774,
      currency: "INR",
    },
  ],
  expenses: [
    {
      id: "phase8-demo-expense-1",
      space_id: "demo",
      description: "Shared taxi from the airport to the lodge",
      amount_minor: 128000,
      currency: "INR",
      payer_id: "demo-host",
      payer_name: "Maya (Expedition Lead)",
      split_method: "equal",
      participants: ["demo-host", "demo-user-2", "demo-user-3", "demo-guest"],
      shares: {
        "demo-host": 32000,
        "demo-user-2": 32000,
        "demo-user-3": 32000,
        "demo-guest": 32000,
      },
      category: "transport",
      notes: "Includes the late arrival pickup.",
      created_by: "demo-host",
      created_at: "2026-11-11T09:30:00Z",
    },
    {
      id: "phase8-demo-expense-2",
      space_id: "demo",
      description: "Groceries and trail snacks for two days",
      amount_minor: 58450,
      currency: "INR",
      payer_id: "demo-user-2",
      payer_name: "Jordan (Navigator)",
      split_method: "equal",
      participants: ["demo-host", "demo-user-2", "demo-user-3", "demo-guest"],
      shares: {
        "demo-host": 14613,
        "demo-user-2": 14612,
        "demo-user-3": 14613,
        "demo-guest": 14612,
      },
      category: "food",
      notes: null,
      created_by: "demo-user-2",
      created_at: "2026-11-11T12:45:00Z",
    },
  ],
};

async function mockLogisticsFixtures(
  page: Page,
  options: { emptyExpenseSummary?: boolean } = {},
) {
  foodRun.content.expires_at = new Date(Date.now() + 15 * 60_000).toISOString();
  await page.route("**/api/v1/spaces/demo/artifacts**", async (route) => {
    const url = new URL(route.request().url());
    const type = url.searchParams.get("type");
    const artifacts =
      type === "bill_split" ? [bill] : type === "food_run" ? [foodRun] : [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        space_id: "demo",
        artifacts,
        total_count: artifacts.length,
      }),
    });
  });

  await page.route("**/api/v1/spaces/demo/event/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const emptyExpenseSummary = {
      space_id: "demo",
      currency: "INR",
      total_expenses_minor: 0,
      balances: [],
      suggested_settlements: [],
      expenses: [],
    };
    const responseByPath: Record<string, unknown> = {
      "/api/v1/spaces/demo/event/overview": {},
      "/api/v1/spaces/demo/event/schedule": [],
      "/api/v1/spaces/demo/event/itinerary": [],
      "/api/v1/spaces/demo/event/expenses/summary": options.emptyExpenseSummary
        ? emptyExpenseSummary
        : expenseSummary,
      "/api/v1/spaces/demo/event/meeting-points": [],
      "/api/v1/spaces/demo/event/location/active": [],
      "/api/v1/spaces/demo/event/check-ins": [],
      "/api/v1/spaces/demo/event/emergency": {},
      "/api/v1/spaces/demo/event/recap": {},
    };
    const body = responseByPath[pathname];
    await route.fulfill({
      status: body === undefined ? 404 : 200,
      contentType: "application/json",
      body: JSON.stringify(
        body ?? { detail: "No inspection fixture for this endpoint" },
      ),
    });
  });
}

async function preparePage(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("mosaic_tour_completed_demo_guest", "true");
  });
}

async function capture(
  page: Page,
  outputDirectory: string,
  routeName: string,
  viewportName: string,
  fixtureMode: "fixture" | "empty-fixture" | "unmocked",
) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${routeName} overflows ${viewportName}`).toBe(false);
  await page.screenshot({
    path: path.join(
      outputDirectory,
      `${routeName}-${viewportName}-${fixtureMode}.png`,
    ),
    fullPage: true,
  });
  return overflow;
}

test("capture populated Logistics & Money screens across six viewports", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const outputDirectory = path.resolve(
    process.env.MOSAIC_PHASE8_OUTPUT ||
      "C:/Users/himes/.codex/visualizations/2026/10/23/01a169bf-820c-7852-96a4-c80fc0efbdee/mosaic-ui-refinement-phase8/before",
  );
  await mkdir(outputDirectory, { recursive: true });
  await preparePage(page);
  await mockLogisticsFixtures(page);

  const captures: Array<Record<string, unknown>> = [];
  const mutationRequests: string[] = [];
  const diagnostics = {
    consoleErrors: [] as string[],
    pageErrors: [] as string[],
  };
  page.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      mutationRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error")
      diagnostics.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));

  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });

    await page.goto("/spaces/demo?tab=bills");
    await expect(
      page.getByText("Mountain lodge group dinner", { exact: true }),
    ).toBeVisible();
    captures.push({
      route: "shared-bills",
      viewport,
      horizontalOverflow: await capture(
        page,
        outputDirectory,
        "shared-bills",
        viewport.name,
        "fixture",
      ),
    });
    if (viewport.name === "desktop" || viewport.name === "mobile") {
      await page.getByRole("button", { name: "New Bill or Tab" }).click();
      await expect(page.getByText("Itemize New Bill or Tab")).toBeVisible();
      await expect(page.locator("#bill-split-title")).toBeFocused();
      await page.screenshot({
        path: path.join(
          outputDirectory,
          `shared-bills-create-form-${viewport.name}-fixture.png`,
        ),
        fullPage: true,
      });
    }

    await page.goto("/spaces/demo?tab=foodrun");
    await expect(
      page.getByRole("heading", { name: "Mountain Leaf Café" }),
    ).toBeVisible();
    captures.push({
      route: "food-runs",
      viewport,
      horizontalOverflow: await capture(
        page,
        outputDirectory,
        "food-runs",
        viewport.name,
        "fixture",
      ),
    });
    if (viewport.name === "desktop" || viewport.name === "mobile") {
      await page.getByRole("button", { name: /Add My Order/ }).click();
      const dialog = page.getByRole("dialog", { name: "Add to Order" });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("#food-run-item-name")).toBeFocused();
      await dialog.getByRole("button", { name: "Add to Checklist" }).focus();
      await page.keyboard.press("Tab");
      await expect(
        dialog.getByRole("button", { name: /Coffee|Tea|Latte/ }).first(),
      ).toBeFocused();
      await page.screenshot({
        path: path.join(
          outputDirectory,
          `food-runs-order-form-${viewport.name}-fixture.png`,
        ),
        fullPage: true,
      });
    }

    await page.goto("/spaces/demo?tab=event&event_section=expenses");
    await expect(
      page.getByRole("heading", { name: "Recorded expenses" }),
    ).toBeVisible();
    captures.push({
      route: "event-os-expenses",
      viewport,
      horizontalOverflow: await capture(
        page,
        outputDirectory,
        "event-os-expenses",
        viewport.name,
        "fixture",
      ),
    });
    if (viewport.name === "desktop" || viewport.name === "mobile") {
      await page.getByRole("button", { name: "Add Expense" }).click();
      await expect(page.getByText("Add a shared expense")).toBeVisible();
      await expect(page.locator("#expense-description")).toBeFocused();
      await page.screenshot({
        path: path.join(
          outputDirectory,
          `event-os-expense-form-${viewport.name}-fixture.png`,
        ),
        fullPage: true,
      });
    }
  }

  await writeFile(
    path.join(outputDirectory, "inspection-metadata.json"),
    JSON.stringify({ mode: "fixture-only", captures, diagnostics }, null, 2),
  );
  expect(diagnostics.pageErrors).toEqual([]);
  expect(mutationRequests).toEqual([]);
});

test("capture unmocked Logistics & Money availability and error states", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const outputDirectory = path.resolve(
    process.env.MOSAIC_PHASE8_OUTPUT ||
      "C:/Users/himes/.codex/visualizations/2026/10/23/01a169bf-820c-7852-96a4-c80fc0efbdee/mosaic-ui-refinement-phase8/before",
  );
  await mkdir(outputDirectory, { recursive: true });
  await preparePage(page);

  const diagnostics = {
    consoleErrors: [] as string[],
    pageErrors: [] as string[],
    failedRequests: [] as string[],
    badResponses: [] as string[],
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
    if (response.status() >= 400) {
      diagnostics.badResponses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });

  const captures: Array<Record<string, unknown>> = [];
  for (const viewport of viewports.filter(
    (item) => item.name === "desktop" || item.name === "mobile",
  )) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    for (const [routeName, route] of [
      ["shared-bills", "/spaces/demo?tab=bills"],
      ["food-runs", "/spaces/demo?tab=foodrun"],
      ["event-os-expenses", "/spaces/demo?tab=event&event_section=expenses"],
    ] as const) {
      await page.goto(route);
      // Let React Query finish its normal retry window so the screenshot shows
      // the settled availability state rather than the transient first load.
      await page.waitForTimeout(8000);
      if (routeName === "shared-bills") {
        await expect(
          page.getByRole("alert").getByText("Shared bills are unavailable"),
        ).toBeVisible();
      } else if (routeName === "food-runs") {
        await expect(
          page.getByRole("alert").getByText("Food runs are unavailable"),
        ).toBeVisible();
      } else {
        await expect(
          page
            .getByRole("alert")
            .getByText("Some information in this section could not be loaded."),
        ).toBeVisible();
      }
      captures.push({
        route: routeName,
        viewport,
        horizontalOverflow: await capture(
          page,
          outputDirectory,
          routeName,
          viewport.name,
          "unmocked",
        ),
      });
    }
  }

  await writeFile(
    path.join(outputDirectory, "unmocked-inspection-metadata.json"),
    JSON.stringify(
      {
        mode: "unmocked",
        apiAvailable: !diagnostics.badResponses.some((item) =>
          item.includes("/api/v1/"),
        ),
        captures,
        diagnostics,
      },
      null,
      2,
    ),
  );
  expect(diagnostics.pageErrors).toEqual([]);
});

test("capture genuine empty states and the food-run start dialog", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const outputDirectory = path.resolve(
    process.env.MOSAIC_PHASE8_OUTPUT ||
      "C:/Users/himes/.codex/visualizations/2026/10/23/01a169bf-820c-7852-96a4-c80fc0efbdee/mosaic-ui-refinement-phase8/before",
  );
  await mkdir(outputDirectory, { recursive: true });
  await preparePage(page);
  await mockLogisticsFixtures(page, { emptyExpenseSummary: true });
  await page.route("**/api/v1/spaces/demo/artifacts**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ space_id: "demo", artifacts: [], total_count: 0 }),
    });
  });
  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto("/spaces/demo?tab=bills");
    await expect(
      page.getByRole("heading", { name: "No shared bills yet" }),
    ).toBeVisible();
    await capture(
      page,
      outputDirectory,
      "shared-bills-empty",
      viewport.name,
      "empty-fixture",
    );

    await page.goto("/spaces/demo?tab=foodrun");
    await expect(
      page.getByRole("heading", { name: "No active food run" }),
    ).toBeVisible();
    await capture(
      page,
      outputDirectory,
      "food-runs-empty",
      viewport.name,
      "empty-fixture",
    );
    if (viewport.name === "desktop" || viewport.name === "mobile") {
      await page.getByRole("button", { name: "Start a food run" }).click();
      const dialog = page.getByRole("dialog", { name: "Start a Food Run" });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("#food-run-destination")).toBeFocused();
      await page.screenshot({
        path: path.join(
          outputDirectory,
          `food-runs-start-form-${viewport.name}-empty-fixture.png`,
        ),
        fullPage: true,
      });
      await dialog.getByRole("button", { name: "Cancel" }).click();
    }

    await page.goto("/spaces/demo?tab=event&event_section=expenses");
    await expect(
      page.getByText("No shared expenses have been recorded yet."),
    ).toBeVisible();
    await capture(
      page,
      outputDirectory,
      "event-os-expenses-empty",
      viewport.name,
      "empty-fixture",
    );
  }
});
