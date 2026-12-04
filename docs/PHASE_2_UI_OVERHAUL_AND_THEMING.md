# Phase 2: UI Overhaul, Navigation Consolidation & Theming

**Status:** Ready for Execution  
**Document Owner:** Senior PM & UI Specialist  
**Target Milestone:** Visual & Architectural Transformation  
**Target Completion:** Sprint 2  

---

## 1. Executive Summary

Phase 2 transforms Mosaic from an unorganized 16-tab prototype into an elegant, focused, and intuitive web application. It introduces a **5-Hub Information Architecture**, replaces cluttered navigation with an ergonomic mobile bottom bar and responsive desktop sidebar, establishes the **Warm Charcoal & Paper** design system, and embeds the **Space Cheat Sheet** directly into the core space experience.

---

## 2. Information Architecture: The 5 Core Hubs

The 16 disjointed tabs currently in `apps/web/src/components/SpaceTabs.tsx` are consolidated into 5 high-utility Hubs:

```
┌────────────────────────────────────────────────────────────────────────┐
│                              MOSAIC SPACE                              │
├─────────────┬─────────────┬─────────────┬──────────────┬───────────────┤
│ 1. TIMELINE │  2. VAULT   │3. LOGISTICS │ 4. P2P DROP  │5. CONTROL HUB │
│  Activity   │   Photos    │    Polls    │ Direct WebRTC│ Settings & QR │
│    Chat     │   Videos    │ Checklists  │ Nearby Peers │  Members/Role │
│ Cheat Sheet │  Documents  │  RSVP/Door  │ Active Queue │ Auto-Destruct │
│  Reactions  │  Lightbox   │ Group Tools │ Fallback UX  │ Memory Archive│
└─────────────┴─────────────┴─────────────┴──────────────┴───────────────┘
```

### Hub 1: Timeline (`tab=timeline`)
- **Purpose:** The real-time heartbeat of the Space.
- **Components:**
  - **Space Cheat Sheet & Pinned Cards (New Feature):** Prominent, collapsible banner at the top of the feed containing critical everyday info:
    - Wi-Fi SSID & Password with a 1-tap "Copy" button.
    - Door lock / gate access code.
    - Physical address / Google Maps coordinates.
    - Host house rules & key announcements.
  - **Activity Stream:** Chronological event cards (joins, shared photos, completed checklist items, poll launches).
  - **Live Chat Stream:** Real-time messages with desktop Enter support, optimistic rendering, and emoji reactions.
  - **Persistent Quick-Composer:** Bottom-docked composer for immediate chat or quick-sharing.

### Hub 2: Vault (`tab=vault`)
- **Purpose:** Centralized media and document repository.
- **Components:**
  - Media grid with responsive thumbnail rendering (aspect-ratio preserved).
  - Filter tabs: *All Media*, *Photos*, *Videos*, *Documents*.
  - Fullscreen Lightbox supporting high-res zoom, `<video controls>`, and batch download.
  - Direct upload drop-zone supporting drag-and-drop and mobile camera roll picker.

### Hub 3: Logistics (`tab=logistics`)
- **Purpose:** Collaborative coordination and group decision making.
- **Components:**
  - **Polls:** Single-choice, multi-choice, and ranked voting with real-time tally bars.
  - **Checklists:** Group task tracking, item assignments, and completion badges.
  - **RSVP & Door Overview:** Quick attendance status, guest counts, and check-in launcher.
  - Integrated hooks for Phase 3 group tools (Gear Tracker, Itinerary, Expense Splitter).

### Hub 4: P2P Drop (`tab=p2p`)
- **Purpose:** Direct browser-to-browser file transfers via WebRTC DataChannels.
- **Components:**
  - **Nearby Peers List:** Active device sessions with presence indicators.
  - **Direct Share Launcher:** Recipient selection, file picker, and recipient approval workflow.
  - **Live Transfer Queue:** Real-time transfer speed, chunk progress bar, and SHA-256 verification indicator.
  - **Truthful Fallback UX:** Clear distinction between direct local P2P transfer and cloud-backed vault fallback.

### Hub 5: Space Control (`tab=control`)
- **Purpose:** Space management, security, and lifecycle.
- **Components:**
  - **Invite & Access:** Space QR code, copyable invite link, and passkey management.
  - **Member Roster:** Member list, role badges (Host, Member), and transfer permission controls.
  - **Auto-Destruct Countdown:** Configurable ephemeral timer with live expiration countdown.
  - **Storage & Archival:** Space disk usage, cloud storage quotas, and memory export triggers.

---

## 3. Design System & Theme Specification

### 3.1 Color Palette & Semantic Tokens

Mosaic uses two carefully calibrated modes designed for ambient comfort and readability:

#### Warm Charcoal Dark Mode (Default)
- `--bg-canvas`: `#0d1117` (Deep slate background)
- `--bg-surface-1`: `#161b22` (Card and panel backgrounds)
- `--bg-surface-2`: `#21262d` (Elevated modals, dropdowns, bottom sheets)
- `--border-subtle`: `#30363d` (Delicate structural dividers)
- `--text-primary`: `#f0f6fc` (High-contrast crisp white)
- `--text-secondary`: `#8b949e` (Muted slate for timestamps and metadata)

#### Paper & Ochre Light Mode
- `--bg-canvas`: `#faf8f5` (Warm natural paper tone)
- `--bg-surface-1`: `#ffffff` (Clean card background)
- `--bg-surface-2`: `#f3ede2` (Warm sand elevation)
- `--border-subtle`: `#e6ded1` (Warm stone borders)
- `--text-primary`: `#1c1917` (Deep espresso text)
- `--text-secondary`: `#78716c` (Warm charcoal metadata)

#### Functional Accent Palette
- **Emerald** (`#10b981` / `#059669`): Online presence, active connection, completed tasks, valid tickets.
- **Amber / Ochre** (`#f59e0b` / `#d97706`): Pending transfers, offline outbox queued mutations, expiring spaces.
- **Indigo / Violet** (`#6366f1` / `#8b5cf6`): WebRTC direct peer-to-peer data channels, host badges.
- **Rose** (`#ef4444` / `#dc2626`): Destructive alerts, revoked passes, errors.

### 3.2 Typography & Hierarchy
- **Font Stack:** Plus Jakarta Sans / Inter for clean geometric legibility on small screens.
- **Type Scale:**
  - Display: `text-2xl font-bold tracking-tight` (Space titles, hub headers)
  - Section Headings: `text-lg font-semibold`
  - Body: `text-sm font-normal leading-relaxed`
  - Microcopy / Metadata: `text-xs font-medium text-secondary`

### 3.3 Mobile-First Ergonomics
- **Bottom Navigation Bar:** On screens `< 768px`, the 5 hubs are anchored to the bottom thumb zone with 48px touch targets and haptic-style active states.
- **Responsive Desktop Sidebar:** On screens `≥ 768px`, navigation transitions to a sleek collapsible left rail with space metadata and quick shortcuts.
- **Contextual Bottom Sheets:** Replace heavy centered modals with fluid bottom slide-up sheets (`max-h-[85vh]` with drag handles) for settings, polls, and checklists.

---

## 4. Implementation Steps & Files Affected

1. **Tokens & Global Styles:**
   - Define CSS variables in `apps/web/src/app/globals.css`.
   - Update Tailwind configuration in `apps/web/tailwind.config.js`.
2. **Space Shell Architecture:**
   - Refactor `apps/web/src/components/SpaceTabs.tsx` &rarr; replace with `SpaceNavigation.tsx` supporting mobile bottom bar + desktop sidebar.
   - Refactor `apps/web/src/app/spaces/[spaceId]/page.tsx` to mount the 5 Hub views cleanly based on active tab state.
3. **Space Cheat Sheet Implementation:**
   - Create `apps/web/src/components/SpaceCheatSheet.tsx` with Wi-Fi copy, door code reveal, and location shortcuts.
   - Add cheat sheet data schema to space metadata (`wifi_ssid`, `wifi_password`, `door_code`, `location_note`).
4. **Hub Components Scaffolding:**
   - `apps/web/src/components/hubs/TimelineHub.tsx`
   - `apps/web/src/components/hubs/VaultHub.tsx`
   - `apps/web/src/components/hubs/LogisticsHub.tsx`
   - `apps/web/src/components/hubs/P2PHub.tsx`
   - `apps/web/src/components/hubs/ControlHub.tsx`

---

## 5. Verification & Acceptance Criteria

1. **Responsive Testing:**
   - Tested and verified at **360px** (mobile portrait) with zero horizontal overflow and seamless thumb navigation.
   - Tested and verified at **1280px** (desktop) with desktop sidebar and multi-column timeline.
2. **Cheat Sheet Usability:**
   - Clicking "Copy Wi-Fi Password" copies string to clipboard and triggers a confirmation toast.
3. **Theme Switcher:**
   - Dark/Light mode toggle functions smoothly without layout shift or unstyled flash.
4. **Automated Verification:**
   - `npm run typecheck` & `npm run lint` pass cleanly with 0 errors.
   - Playwright test covers switching across all 5 Hubs on mobile and desktop viewports.
