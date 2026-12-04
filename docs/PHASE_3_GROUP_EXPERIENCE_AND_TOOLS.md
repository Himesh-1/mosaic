# Phase 3: Group Gathering Experience & Coordination Tools

**Status:** Ready for Execution  
**Document Owner:** Senior PM & UI Specialist  
**Target Milestone:** Real-World Gathering & Event Utilities  
**Target Completion:** Sprint 3  

---

## 1. Executive Summary

Phase 3 introduces high-utility group features tailored for real-world gatherings—such as parties, weekend trips, potlucks, campouts, and celebrations. These tools solve the common coordination headaches of group events (who brings what, splitting expenses, party TV displays, itinerary scheduling, and post-event memory preservation) while remaining strictly private, offline-resilient, and phone-first.

---

## 2. Feature Specifications

### 2.1 "Who's Bringing What?" Gear & Potluck Tracker
- **Target Experience:** Potlucks, campouts, cookouts, group trips.
- **Problem:** Standard checklists lack item claiming, leading to 3 people bringing chips and nobody bringing ice.
- **Specification:**
  - Specialized list embedded within the **Logistics Hub**.
  - Items support a target quantity (e.g., *"Camp Chairs (4)"*, *"Bag of Ice (2)"*, *"Grill Charcoal"*).
  - Any space member can tap **"I'll Bring This"** to claim an item or allocate a specific quantity.
  - Displays claimant avatar and name directly on the item chip.
  - Real-time sync via WebSocket; optimistic local claiming via IndexedDB outbox.
- **API & Data Contract:**
  - Table: `gear_items` (`id`, `space_id`, `title`, `target_qty`, `claimed_qty`, `claimed_by_json`, `created_at`).
  - Event: `gear.item_claimed`, `gear.item_added`, `gear.item_released`.

---

### 2.2 Ambient Living Room TV Kiosk & Projector Mode
- **Target Experience:** Parties, celebrations, hackathons, weddings.
- **Problem:** At gatherings, hosts want a shared screen displaying memories and inviting newcomers to join, without exposing private admin panels.
- **Specification:**
  - Dedicated full-screen route: `/spaces/[id]/live` (also accessible via full-screen button in Vault Hub).
  - **Ambient Photo Stream:** Automatically transitions through all uploaded photos and videos in the Space Vault with smooth cross-fades (customizable interval: 5s, 10s, 15s).
  - **Live Join Corner:** Persistent, high-contrast QR code in the bottom-right corner with text: *"Scan to Join [Space Name] & Share Photos"*.
  - **Live Banner Ticker:** Optional bottom ticker highlighting new activity, announcements, or pinned messages in real time.
  - Optimized for low CPU usage on smart TVs, Chromecasts, and HDMI-connected laptops.

---

### 2.3 Standalone Memory Scrapbook (.html) & Capsule Export
- **Target Experience:** Post-event preservation, all completed Spaces.
- **Problem:** Cloud platforms hold memories hostage or charge monthly fees. When a temporary Space expires or is completed, members want a permanent, tangible keepsake.
- **Specification:**
  - One-click **"Export Memory Capsule"** action in the Space Control Hub.
  - Client-side or worker generates a single, self-contained `.html` file (or bundled `.zip` with original full-resolution media).
  - **Zero-Dependency:** The exported `.html` file requires no server, no internet, and no build tools. Double-clicking it opens an interactive, elegant gallery in any browser offline.
  - Includes:
    - Cover banner with Space title, date range, location, and guest roster.
    - Curated photo & video carousel with zoomable lightbox.
    - Top chat moments, reactions, and poll results.
    - Space timeline summary.

---

### 2.4 Visual Itinerary & .ics Calendar Sync
- **Target Experience:** Multi-day trips, festivals, conferences, family reunions.
- **Problem:** Group trip schedules get buried in chat messages or scattered across external calendar invites.
- **Specification:**
  - Chronological schedule cards organized by day/time in the **Logistics Hub**:
    - Day 1: *"10:00 AM — Trailhead Meetup"*, *"1:00 PM — Picnic Lunch"*, *"7:30 PM — Group Dinner"*.
  - Location tags with 1-tap map coordinate launcher.
  - **1-Tap Calendar Export:**
    - Download standard `.ics` file compatible with Apple Calendar, Outlook, and Android.
    - One-click **"Add to Google Calendar"** web deep-link.
  - Real-time schedule changes broadcast an activity event so guests are notified of time updates.

---

### 2.5 Group Tab & Shared Expense Splitter
- **Target Experience:** Shared meals, vacation rentals, grocery runs, road trips.
- **Problem:** Switching to third-party expense apps requires everyone to download a new app and create accounts.
- **Specification:**
  - Collaborative ledger in the **Logistics Hub**.
  - Record an expense: Description, Amount, Currency (e.g. USD, EUR, INR), Paid By (member), and Split Mode (Equal Split, Custom Exclusions).
  - **Settlement Calculator:** Automatically runs a greedy debt simplification algorithm to compute the minimal transactions needed to settle all debts (e.g. *"Alice pays Bob $24"*, *"David pays Carol $10"*).
  - Non-custodial & trust-based: Mosaic provides the exact settlement tally; members settle directly via cash, Venmo, UPI, or Revolut with a "Mark as Paid" receipt toggle.

---

### 2.6 RSVP & QR Door Scanner Integration
- **Target Experience:** Private parties, ticketed gatherings, club meetups.
- **Specification:**
  - Public RSVP preview page showing guest status counts: *"Going (14) · Maybe (5) · Can't Go (2)"*.
  - Host **"Scan Pass"** button in Space Control opening the device camera to scan attendee QR passes in real time.
  - Instant audio/visual verification feedback: Green checkmark for valid pass; Amber warning if ticket was already checked in; Red alert if invalid.

---

## 3. Architecture & Data Model Impacts

```text
apps/api/
  src/models/gear.py          # Gear & potluck persistence
  src/models/expenses.py      # Expense ledger & splits
  src/models/itinerary.py     # Itinerary schedule items
  src/routers/gear.py         # REST endpoints for gear claiming
  src/routers/expenses.py     # REST endpoints for expense math
  src/routers/itinerary.py    # REST endpoints for calendar events
apps/web/
  src/components/hubs/LogisticsHub.tsx # Mounts Gear, Itinerary, Expense tabs
  src/components/gear/                 # Gear & Potluck UI
  src/components/expenses/             # Expense Ledger & Settlement UI
  src/components/itinerary/            # Timeline Schedule & .ics generator
  src/components/kiosk/                # Ambient TV Kiosk mode (/spaces/[id]/live)
  src/utils/scrapbookExport.ts         # Self-contained offline HTML generator
```

---

## 4. Verification & Acceptance Criteria

1. **Gear Claiming:**
   - User claims "Camp Chairs (2)"; remaining needed updates from 4 to 2 in real time across second browser session.
2. **TV Kiosk Mode:**
   - Navigating to `/spaces/[id]/live` hides navigation bars, enters ambient slideshow, and renders sharp, scannable QR code.
3. **Memory Capsule:**
   - Generated `.html` scrapbook opens from the local filesystem (`file:///`) in Chrome and Safari with zero internet, rendering all embedded media and text.
4. **Expense Settlement:**
   - Unit tests verify settlement algorithm correctly simplifies 3-way and 5-way cyclical debts to minimal transactions.
5. **Calendar Export:**
   - Clicking `.ics` downloads valid RFC 5545 iCalendar file that imports cleanly into Apple and Google Calendar.
