import { expect, test, type Page } from "@playwright/test";

const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const endsAt = new Date(
  Date.now() + 7 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000,
).toISOString();
const publicEvent = {
  id: "event-public-1",
  slug: "garden-workshop",
  title: "Community Garden Workshop",
  short_description: "Learn to grow food together.",
  description: "A hands-on afternoon at the community garden.",
  category: "Workshop",
  tags: ["gardening", "community"],
  starts_at: startsAt,
  ends_at: endsAt,
  time_zone: "Asia/Kolkata",
  venue_name: "Green Corner",
  address: "12 Garden Lane",
  city: "Pune",
  region: "Maharashtra",
  country: "India",
  organizer_name: "Garden Host",
  status: "upcoming",
  registration_policy: "disabled",
  registration_open: false,
};

const organizerEvent = {
  ...publicEvent,
  visibility: "public",
  publication_status: "draft",
  lifecycle_status: "scheduled",
  associated_space_id: null,
};

const emptyRegistrationList = {
  items: [],
  total: 0,
  counts: { pending: 0, registered: 0, rejected: 0, cancelled: 0 },
  limit: 20,
  offset: 0,
};

async function signInMockOrganizer(page: Page) {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "organizer-1",
          email: "host@example.com",
          display_name: "Garden Host",
          avatar_asset_id: null,
          is_guest: false,
          email_verified: true,
          status: "active",
          created_at: new Date().toISOString(),
        },
        session: {
          id: "session-1",
          token: "test-session",
          device_id: "device-1",
          device_label: "Browser",
          last_seen_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        },
      }),
    }),
  );
  await page.route("**/api/v1/devices", (route) =>
    route.fulfill({ status: 201, contentType: "application/json", body: "{}" }),
  );
  await page.route("**/api/v1/events/**/ticket-types**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [] }),
    }),
  );
  await page.route("**/api/v1/events/**/ticketing-summary", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        event_id: "event-public-1",
        orders_completed: 0,
        orders_pending_payment: 0,
        gross_minor: 0,
        currency: "INR",
        ticket_types: [],
      }),
    }),
  );
  await page.route("**/api/v1/events/**/tickets?*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }),
    }),
  );
  await page.route("**/api/v1/events/my-tickets**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
    }),
  );
  await page.route("**/api/v1/orders/my**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
    }),
  );
}

test("Discover search loads public Events and stays within narrow phone widths", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "http_401", message: "Authentication required." },
      }),
    }),
  );
  await page.route("**/api/v1/events**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [publicEvent],
        categories: ["Workshop"],
        total: 1,
        limit: 12,
        offset: 0,
      }),
    }),
  );
  await page.goto("/discover");
  await expect(
    page.getByRole("heading", { name: "Find something happening." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Community Garden Workshop/ }),
  ).toBeVisible();
  await page.getByLabel("Search public Events").fill("garden");
  await page.getByRole("button", { name: "Search Events" }).click();
  await expect(page.getByText("1 Event found")).toBeVisible();

  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const noHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    );
    expect(
      noHorizontalOverflow,
      `horizontal overflow at ${width}px`,
    ).toBeTruthy();
  }
});

test("Public Event details expose event information without a private Space identifier", async ({
  page,
}) => {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "http_401", message: "Authentication required." },
      }),
    }),
  );
  await page.route("**/api/v1/events/by-slug/garden-workshop", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(publicEvent),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/ticket-types", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [] }),
    }),
  );
  await page.goto("/events/garden-workshop");
  await expect(
    page.getByRole("heading", { name: "Community Garden Workshop" }),
  ).toBeVisible();
  await expect(page.getByText("Organized by", { exact: true })).toBeVisible();
  await expect(page.getByText("Garden Host")).toBeVisible();
  await expect(page.getByText("Private planning Space")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share Event" })).toBeVisible();
});

test("Organizer can save a draft and publish it", async ({ page }) => {
  let published = false;
  await signInMockOrganizer(page);
  await page.route("**/api/v1/spaces", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route("**/api/v1/events", (route) =>
    route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify(organizerEvent),
    }),
  );
  await page.route("**/api/v1/events/mine/event-public-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...organizerEvent,
        publication_status: published ? "published" : "draft",
      }),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/registrations**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(emptyRegistrationList),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/publish", (route) => {
    published = true;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...organizerEvent,
        publication_status: "published",
      }),
    });
  });

  await page.goto("/create");
  await page.getByRole("button", { name: "Create an Event" }).click();
  await page.getByLabel("Event title").fill("Community Garden Workshop");
  await page.getByLabel("City", { exact: true }).fill("Pune");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/events\/manage\/event-public-1$/);
  await expect(page.getByText("draft", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Publish Event" }).click();
  await expect(page.getByText("Event published.")).toBeVisible();
});

test("Organizer can create a ticket type with an INR price", async ({
  page,
}) => {
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/mine/event-public-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(organizerEvent),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/registrations", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(emptyRegistrationList),
    }),
  );
  await page.route(
    "**/api/v1/events/event-public-1/ticket-types",
    async (route) => {
      expect(route.request().method()).toBe("POST");
      expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
      const payload = route.request().postDataJSON();
      expect(payload).toMatchObject({
        name: "General Admission",
        price_minor: 7550,
        currency: "INR",
        quantity_total: 30,
      });
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "ticket-type-000000000000000001",
          event_id: "event-public-1",
          name: "General Admission",
          description: null,
          price_minor: 7550,
          currency: "INR",
          quantity_total: 30,
          available_quantity: 30,
          max_per_order: 10,
          max_per_attendee: 10,
          sales_starts_at: null,
          sales_ends_at: null,
          enabled: true,
          sales_status: "on_sale",
          payment_available: false,
        }),
      });
    },
  );

  await page.goto("/events/manage/event-public-1");
  await page.getByLabel("Price (INR)").fill("75.50");
  await page.getByLabel("Total quantity").fill("30");
  await page.getByRole("button", { name: "Create ticket type" }).click();
  await expect(page.getByText("Ticket type created.")).toBeVisible();
});

test("Attendee can register and cancel from the public Event page", async ({
  page,
}) => {
  let registration: Record<string, unknown> | null = null;
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/by-slug/garden-workshop", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...publicEvent,
        registration_policy: "open",
        registration_open: true,
      }),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/registration", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(registration),
    }),
  );
  await page.route(
    "**/api/v1/events/event-public-1/registrations",
    async (route) => {
      registration = {
        id: "registration-1",
        event_id: "event-public-1",
        status: "registered",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        reviewed_at: null,
        cancelled_at: null,
      };
      expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(registration),
      });
    },
  );
  await page.route(
    "**/api/v1/events/event-public-1/registration/cancel",
    async (route) => {
      registration = {
        ...registration!,
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
      };
      expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(registration),
      });
    },
  );
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/events/garden-workshop");
  await page.getByRole("button", { name: "Register" }).click();
  await expect(
    page.getByText("You are registered for this Event."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel registration" }).click();
  await expect(
    page.getByText("This registration is closed and cannot be reopened."),
  ).toBeVisible();
});

test("My Plans only shows the authenticated user's registration records", async ({
  page,
}) => {
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/my-registrations**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            registration: {
              id: "registration-1",
              event_id: "event-public-1",
              status: "registered",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              reviewed_at: null,
              cancelled_at: null,
            },
            event: {
              ...publicEvent,
              registration_policy: "open",
              registration_open: true,
            },
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      }),
    }),
  );
  await page.goto("/plans");
  await expect(page.getByRole("heading", { name: "My Plans" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upcoming" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Community Garden Workshop" }),
  ).toHaveAttribute("href", "/events/garden-workshop");
  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `horizontal overflow at ${width}px`,
    ).toBeTruthy();
  }
});

test("Event organizer can review a pending registration", async ({ page }) => {
  let approved = false;
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/mine/event-public-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...organizerEvent,
        registration_policy: "approval",
      }),
    }),
  );
  await page.route("**/api/v1/spaces", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await page.route(
    "**/api/v1/events/event-public-1/registrations?**",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              id: "registration-1",
              attendee_name: "Sam Attendee",
              status: approved ? "registered" : "pending",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              reviewed_at: approved ? new Date().toISOString() : null,
              cancelled_at: null,
            },
          ],
          total: 1,
          counts: {
            pending: approved ? 0 : 1,
            registered: approved ? 1 : 0,
            rejected: 0,
            cancelled: 0,
          },
          limit: 20,
          offset: 0,
        }),
      }),
  );
  await page.route(
    "**/api/v1/events/event-public-1/registrations/registration-1/approve",
    async (route) => {
      approved = true;
      expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "registration-1",
          event_id: "event-public-1",
          status: "registered",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          reviewed_at: new Date().toISOString(),
          cancelled_at: null,
        }),
      });
    },
  );
  await page.goto("/events/manage/event-public-1");
  await expect(
    page.getByRole("heading", { name: "Registrations" }),
  ).toBeVisible();
  await expect(page.getByText("Sam Attendee")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Registration approved.")).toBeVisible();
  await expect(page.getByText("1 confirmed")).toBeVisible();
});

test("Attendee can claim a free ticket and open its persistent QR ticket", async ({
  page,
}) => {
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/by-slug/garden-workshop", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(publicEvent),
    }),
  );
  await page.route("**/api/v1/events/event-public-1/ticket-types", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            id: "ticket-type-000000000000000001",
            event_id: "event-public-1",
            name: "General Admission",
            description: "Free entry",
            price_minor: 0,
            currency: "INR",
            quantity_total: 10,
            available_quantity: 10,
            max_per_order: 10,
            max_per_attendee: 10,
            sales_starts_at: null,
            sales_ends_at: null,
            enabled: true,
            sales_status: "on_sale",
            payment_available: false,
          },
        ],
      }),
    }),
  );
  const credential = "mzt1_bm9uLXNlY3JldC1maXh0dXJlLWNyZWRlbnRpYWw";
  await page.route("**/api/v1/events/event-public-1/orders", async (route) => {
    expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
    expect(route.request().postDataJSON().items[0].quantity).toBe(1);
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        id: "order-1",
        public_reference: "MZO-ABC123",
        event_id: "event-public-1",
        event_title: publicEvent.title,
        status: "completed",
        subtotal_minor: 0,
        total_minor: 0,
        currency: "INR",
        payment_status: null,
        created_at: new Date().toISOString(),
        items: [
          {
            ticket_type_id: "ticket-type-000000000000000001",
            ticket_name: "General Admission",
            unit_price_minor: 0,
            quantity: 1,
            line_total_minor: 0,
          },
        ],
        tickets: [
          {
            id: "ticket-1",
            public_reference: "MZT-ABCDEF0123456789",
            status: "issued",
            ticket_type_name: "General Admission",
            issued_at: new Date().toISOString(),
            validated_at: null,
            credential,
          },
        ],
      }),
    });
  });
  await page.route("**/api/v1/tickets/ticket-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "ticket-1",
        public_reference: "MZT-ABCDEF0123456789",
        status: "issued",
        event_id: "event-public-1",
        event_slug: publicEvent.slug,
        event_title: publicEvent.title,
        event_status: "upcoming",
        starts_at: startsAt,
        ends_at: endsAt,
        time_zone: "Asia/Kolkata",
        venue_name: publicEvent.venue_name,
        city: publicEvent.city,
        ticket_type_id: "ticket-type-000000000000000001",
        ticket_type_name: "General Admission",
        order_id: "order-1",
        order_reference: "MZO-ABC123",
        issued_at: new Date().toISOString(),
        validated_at: null,
        credential,
      }),
    }),
  );

  await page.goto("/events/garden-workshop");
  await page.getByLabel("General Admission quantity").fill("1");
  await expect(page.getByText("No payment is due.")).toBeVisible();
  await page.getByRole("button", { name: "Get free tickets" }).click();
  await expect(
    page.getByRole("heading", { name: "Your tickets are ready" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open your ticket" }).click();
  await expect(
    page.getByRole("heading", { name: publicEvent.title }),
  ).toBeVisible();
  await expect(page.locator("svg[aria-label^='Entry QR code']")).toBeVisible();
});

test("Event organizer can validate a ticket with manual code entry", async ({
  page,
}) => {
  await signInMockOrganizer(page);
  await page.route("**/api/v1/events/mine/event-public-1", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(organizerEvent),
    }),
  );
  await page.route(
    "**/api/v1/events/event-public-1/tickets/validate",
    async (route) => {
      expect(route.request().headers()["x-client-mutation-id"]).toBeTruthy();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          outcome: "accepted",
          message: "Valid ticket. Entry recorded.",
          ticket_reference: "MZT-ABCDEF0123456789",
          ticket_type_name: "General Admission",
          attendee_name: "Sam Attendee",
          validated_at: new Date().toISOString(),
        }),
      });
    },
  );
  await page.goto("/events/manage/event-public-1/validate");
  await page
    .getByLabel("Ticket code")
    .fill("mzt1_a-valid-signed-ticket-credential");
  await page.getByRole("button", { name: "Validate and record entry" }).click();
  await expect(
    page.getByRole("heading", { name: "Valid ticket — entry recorded." }),
  ).toBeVisible();
  await expect(page.getByText("Sam Attendee")).toBeVisible();
});
