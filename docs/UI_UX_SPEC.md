# Mosaic — UI/UX Specification

**Status:** Foundation experience specification  
**Release covered:** Web-first MVP  
**Companion documents:** `PROJECT_SPEC.md` and `SYSTEM_DESIGN.md`  
**Audience:** Product designers, frontend engineers, and AI implementation agents

---

## 1. Experience goal

Mosaic should feel like entering the living digital counterpart of a real-world gathering.

It must not feel like:

- a corporate project-management dashboard;
- a generic WhatsApp/Discord clone with a few extra tabs;
- a technical network-monitoring tool;
- a social feed designed for strangers.

It should feel **warm, immediate, private, communal, and alive**. A person joining a Space should quickly understand: _who is here, what is happening, what has been shared, and what I can do next._

The interface makes collaboration and device cooperation visible without asking ordinary users to understand WebRTC, syncing, or network topology.

## 2. Design principles

1. **The Space is the place.** The Space title, people, shared activity, and current purpose are always legible.
2. **Invite, then belong.** Joining from a QR code must be a calm, one-minute flow with no technical setup.
3. **Make shared activity the home.** The landing view inside a Space is a living timeline, not an empty dashboard.
4. **One confident primary action.** On any narrow screen, the next useful action is obvious: Share, Join, Send, Vote, or Retry.
5. **Show delivery truthfully.** A user always knows whether something is sending, queued, directly transferring, uploaded, delivered, failed, or cancelled.
6. **Use progressive disclosure.** The interface is simple by default; member controls, transfer diagnostics, and advanced actions appear only when relevant.
7. **Respect personal boundaries.** Camera, file, location, notification, and peer-connection actions explain why permission is needed before asking.
8. **Design for interruptions.** Weak connectivity, a phone rotation, a page refresh, or a rejected transfer must not destroy a user’s confidence or work.
9. **Phone first, desktop enhanced.** Every core flow fits a narrow browser; laptop layouts add context, not required complexity.
10. **Leave a memory, not a mess.** When a Space ends, Mosaic helps the group revisit the experience through a clear summary and gallery.

## 3. Product personality and voice

### Personality

Mosaic is a thoughtful host: organized but never formal, technically capable but not showy, and warm without being childish.

### Voice rules

- Use plain, human language: “Sending to Riya” rather than “Initiating peer data channel.”
- Explain technical limitations as a next step: “Direct connection didn’t work. Share through this Space instead.”
- State consequences before asking for permission: “Allow camera access to add a photo to this Space.”
- Avoid blame: “Couldn’t send yet” rather than “Upload error.”
- Use friendly but restrained celebration: a small welcome when a person joins; no confetti for routine actions.

### Preferred labels

| Use             | Avoid                                     |
| --------------- | ----------------------------------------- |
| Space           | Room, channel, workspace                  |
| People          | Users, nodes (except optional debug view) |
| Share           | Submit, publish                           |
| Activity        | Event log                                 |
| Direct transfer | P2P transfer, DataChannel                 |
| Saving / queued | Sync operation pending                    |
| Connection      | Network topology                          |
| Complete Space  | Close room, terminate                     |

## 4. Primary users and device context

| User        | Typical device/context                          | Interface priority                                      |
| ----------- | ----------------------------------------------- | ------------------------------------------------------- |
| Host        | Laptop before/during event; phone in the moment | Create, invite, see people, moderate, complete Space    |
| Participant | Phone browser, possibly poor connectivity       | Join, orient, share a photo/message, see group activity |
| Contributor | Laptop or phone with a file                     | Clear media upload or direct transfer flow              |
| Curator     | Laptop after event                              | Browse media, identify highlights, view final summary   |

### Supported viewport modes

| Mode               |   Width guideline | Design behavior                                                                     |
| ------------------ | ----------------: | ----------------------------------------------------------------------------------- |
| Compact phone      |        320–599 px | Bottom navigation, full-screen sheets, one-column timeline, persistent Share button |
| Large phone/tablet |       600–1023 px | Wider cards/grid, contextual panels when useful                                     |
| Desktop            | 1024 px and above | Left Space navigation, central content, optional People/context rail                |

Support both portrait and landscape. Never require hover to discover an essential action.

## 5. Information architecture

### 5.1 Global structure

```text
Mosaic
├── Global application shell
│   ├── Home / authenticated overview
│   ├── My Spaces (active and completed Spaces)
│   ├── Create (choose Space or public Event)
│   ├── Discover (public Events)
│   ├── My Plans (the signed-in user's Public Event registrations)
│   ├── Profile & account (identity and sign-out)
│   └── QuickDrop (standalone sharing utility)
├── Join invitation (token / QR link)
│
└── Space
    ├── Overview (activity)
    ├── Chat & Collaboration (chat, polls, decisions, checklists, Q&A)
    ├── Events & Activities (Event OS, trivia, games, expo, sponsors, focus, Orchestra)
    ├── Logistics & Money (food runs, bill splitting)
    ├── Media & Sharing (gallery, uploads, Space share action)
    ├── Memory & Intelligence (Recall and exports)
    ├── People & Management (members, invitations, settings, lifecycle)
    └── Stage projector (specialized route)
```

### 5.2 Navigation model

Global navigation uses the existing Home route and real Space data. My Spaces links to the active Space list; completed Spaces remain available from the same overview. Create opens a choice between a private Space and a public Event. Discover opens the public Event catalog. My Plans shows the signed-in user's real Public Event registrations. Profile & account exposes current identity and sign-out only; do not imply unsupported preferences or session-management controls. QuickDrop remains a separate utility.

Inside a Space, the desktop sidebar presents the seven workflow groups above. Overview is a direct destination; the other group headings expand or collapse their existing feature links. The selected feature's group opens on direct load and when it is selected, and users may keep multiple groups open. Tablet keeps the sidebar at a narrower width with the same disclosures so the main content retains usable space. The phone bottom bar keeps Activity, Chat, Share, QuickDrop, and More available; More opens a grouped disclosure sheet rather than repeating every feature in one long list. QuickDrop and the projector remain standalone destinations. Space selection is reflected in the `tab` query parameter so refresh and browser history preserve navigation. Missing or invalid values safely resolve to Overview while retaining unrelated query parameters.

Space Overview prioritizes the latest announcement, open polls and checklist tasks, future schedule entries, recent media, and the newest activity events. It uses the existing Space data sources, shows loading and retryable error states instead of false empty states, and keeps connection diagnostics in the Space header/options rather than repeating technical status in the dashboard.

### 5.3 Navigation rules

- The current Space name is always available in the header or sidebar.
- Keep global navigation visually and structurally distinct from Space sections.
- Discover is a working destination backed by published public Event records; it never lists Spaces. My Plans opens the signed-in user's registration list and shows an account prompt for visitors who are signed out or using a guest session.
- Keep all implemented Space features reachable from their grouped section, on desktop and phone.
- Keep group disclosures keyboard-operable with `aria-expanded` and a visible focus state; the selected destination stays highlighted when its group is open.
- Keep Overview focused on a small, current snapshot; feature interfaces remain in their existing destinations.
- Preserve legacy Space URLs; a missing `tab` parameter opens Overview.
- Preserve scroll position and selected filter when switching between destinations within a Space.
- Back from a deep view returns to the relevant Space destination, not an arbitrary browser history state.
- The Space’s status (`Active`, `Completing`, `Completed`) changes the header and allowed actions consistently.
- A completed Space remains browsable; contribution controls become unavailable with a helpful explanation.

## 6. Layout system

### 6.1 Desktop Space shell

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ ‹ My Spaces   [Mount Abu Trip ▾]          ◉ Connected              [You ▾]   │
├───────────────────┬───────────────────────────────────┬──────────────────────┤
│  COVER / SPACE    │                                   │                      │
│  Mount Abu Trip   │    Activity                        │  PEOPLE (optional)  │
│  12–15 Sep        │    “A shared place for the trip”  │  8 here now         │
│                   │                                   │  • Asha  ●          │
│  ◉ Active         │    [Share something]              │  • Riya  ●          │
│                   │                                   │  • Dev   reconnecting│
│  Home             │    Timeline cards                 │                      │
│  Chat             │    ┌─────────────────────────┐    │  [Invite people]    │
│  Gallery          │    │ Riya added 3 photos      │    │                      │
│  Organize         │    └─────────────────────────┘    │                      │
│  People           │    ┌─────────────────────────┐    │                      │
│                   │    │ Poll: When do we leave? │    │                      │
│  [Complete Space] │    └─────────────────────────┘    │                      │
└───────────────────┴───────────────────────────────────┴──────────────────────┘
```

The people rail is hidden at lower desktop widths and can be toggled. It is supplemental; all People controls remain available as a destination.

### 6.2 Phone Space shell

```text
┌──────────────────────────────┐
│ ‹  Mount Abu Trip       ◉     │
│    8 people · Active          │
├──────────────────────────────┤
│ Activity                      │
│ [Share something with group]  │
│                               │
│ Timeline cards                │
│                               │
│                       [＋]    │
├──────────────────────────────┤
│ Activity Chat Share QuickDrop More │
└──────────────────────────────┘
```

The floating/share control must not cover important content or browser UI. On small screens it opens a full-height action sheet.

### 6.3 Spacing, sizing, and touch

- Base spacing unit: 4 px. Use an 8 px rhythm for most layout gaps.
- Minimum interactive target: 44 × 44 px.
- App content max width: 1,280 px; timeline reading column: 640–760 px.
- Card corner radius: 12–16 px; sheets/dialogs: 20–24 px.
- Keep primary content at least 16 px from viewport edges on phones, 24–32 px on desktop.
- Use safe-area insets for mobile bottom navigation and sheets.

## 7. Visual design system

### 7.1 Visual direction

The visual system uses a calm, cool-neutral foundation with Mosaic’s established indigo identity. Indigo makes actions and navigation easy to recognize across public event surfaces and private Spaces; lavender adds a restrained secondary accent. Mint, coral, and amber are reserved for meaningful content or status cues. Real people, event artwork, and shared media provide most of the visual variety.

Use solid surfaces, clear borders, and modest elevation as the default. Keep gradients to small, purposeful brand or event artwork accents. Avoid routine glow, glass blur, decorative background gradients, and color-only status indicators.

### 7.2 Color tokens

Use semantic tokens in code, not raw color values. The initial palette below is a starting point and must pass contrast checks.

| Token            | Light value | Use                                     |
| ---------------- | ----------- | --------------------------------------- |
| `surface.canvas` | `#F4F5F9`   | App background                          |
| `surface.base`   | `#FFFFFF`   | Cards, sheets, inputs                   |
| `surface.subtle` | `#F1F3F9`   | Quiet sections and hover surfaces       |
| `text.primary`   | `#0F172A`   | Main text                               |
| `text.secondary` | `#475569`   | Supporting text                         |
| `border.subtle`  | `#E2E8F0`   | Low-emphasis dividers                   |
| `brand.primary`  | `#4F46E5`   | Main action, links, selected navigation |
| `brand.strong`   | `#3525CD`   | Hover/pressed brand state               |
| `accent.sun`     | `#F59E0B`   | Warm highlight, limited use             |
| `accent.lilac`   | `#8127CF`   | Media/memory accents, limited use       |
| `status.success` | `#15803D`   | Confirmed/success                       |
| `status.warning` | `#A16207`   | Queued/attention                        |
| `status.danger`  | `#B42318`   | Failed/destructive                      |
| `status.info`    | `#1D4ED8`   | Informational states                    |

These values are implemented in `apps/web/src/styles/tokens.css`. Keep the semantic token names stable when adjusting values. Dark mode is not enabled in this stage: feature screens still contain light-only styling. Add a `[data-theme="dark"]` token override only when the full application can use and verify it; do not mechanically invert raw colors.

### 7.3 Typography

Use one accessible sans-serif family available through web font loading with a robust system fallback (for example Inter or Geist + system UI).

| Role    | Size / line height | Weight  | Use                                        |
| ------- | ------------------ | ------- | ------------------------------------------ |
| Display | 28–36 / 1.15       | 650–700 | Space title on desktop, key public headers |
| H1      | 24–28 / 1.2        | 650–700 | Primary page heading                       |
| H2      | 18–20 / 1.3        | 600–650 | Section headings/card titles               |
| Body    | 15–16 / 1.5        | 400–450 | Main reading text                          |
| Meta    | 12–14 / 1.35       | 450–550 | Timestamps, status, counts                 |
| Button  | 14–16 / 1.2        | 550–650 | Interactive labels                         |

Use tabular numerals for transfer progress and time where supported. Never make body copy smaller than 14 px.

### 7.4 Component states

Every interactive component has visible default, hover (where relevant), focus-visible, pressed, disabled, loading, and error states. Keyboard focus uses a high-contrast outline with a 2 px offset; it is never removed.

### 7.5 Shared implementation rules

- Use semantic tokens for shared component colors, spacing, typography, shape, elevation, and motion. Feature artwork may provide its own colors.
- Buttons retain the `primary`, `secondary`, `ghost`, and `danger` variants; `subtle` and `success` are available for non-destructive contextual actions.
- App dialogs share focus entry, Tab containment, and focus restoration. Dialogs retain their own close and cancellation policy.
- Respect `prefers-reduced-motion`. Motion should explain state changes and must not be required to understand them.

## 8. Reusable component inventory

| Component              | Requirements                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| App header             | Back/switch Space, title, compact people count, connectivity chip, account actions.        |
| Space identity block   | Cover color/image, title, dates/purpose, lifecycle status.                                 |
| Avatar + presence      | Initial/avatar image, accessible name, visible status not conveyed by color alone.         |
| Status chip            | Icon + label for Connected, Reconnecting, Offline, Queued, Completed, etc.                 |
| Primary button         | Strong brand fill, direct action verb, loading state retains label context.                |
| Secondary/ghost button | Lower emphasis actions, clear focus/hover.                                                 |
| Icon button            | Tooltip/accessible label; no icon-only destructive action without confirmation.            |
| Activity card          | Actor, action, relevant content preview, timestamp, direct path to source view.            |
| Media tile             | Thumbnail/file type, creator, transfer/processing state, selection support.                |
| Composer               | Text area with send; explicit attachment/share controls; draft persistence.                |
| Bottom sheet/dialog    | Focus trap, predictable close, safe-area padding, does not hide the primary action.        |
| Toast                  | Transient confirmation only; actionable/important errors remain in context until resolved. |
| Empty state            | One sentence of meaning, one relevant action, no decorative dead end.                      |
| Skeleton               | Match final layout; never use indefinite animated shimmer for an error/offline state.      |

## 9. Detailed screens and flows

### 9.1 Public landing / My Spaces

**Purpose:** Let an existing user resume a Space or create one; tell a new visitor what Mosaic is without overwhelming them.

**Structure:**

- Simple Mosaic mark and concise headline: “A shared place for what you’re doing together.”
- Primary actions: **Create a Space** and **Join a Space**.
- Signed-in view lists active Spaces first, then completed Spaces.
- Each Space card shows cover, title, purpose/date, member count, last meaningful activity, and status.

**Empty state:**

> No Spaces yet. Create one for a trip, event, or a group working together.

Primary action: **Create your first Space**. Secondary action: **Join with an invite**.

Do not display public popularity, follower counts, or a discovery feed.

### 9.2 Create a Space

**Form pattern:** a short, single-page form with progressive optional details; do not use a multi-step wizard for the MVP.

Required:

- Space name (examples as placeholder: “Mount Abu Trip”, “Build Night”, “Riya’s Birthday”)
- Purpose/template: `Trip`, `Event`, `Team`, `Gathering`, `Custom`

Optional:

- Date range
- Short description
- Cover color/image

Primary action: **Create Space**.

After successful creation, take the host straight to the new Space home and show the Invite sheet automatically. The user should never have to hunt for a link after making a Space.

### 9.3 Invite and QR code

**Purpose:** Get a real-world group in quickly.

```text
┌──────────────────────────────┐
│ Invite to Mount Abu Trip     │
│                              │
│          [ QR CODE ]         │
│                              │
│ Scan to join in your browser │
│                              │
│ [Copy invite link]           │
│ [Share]                      │
│                              │
│ Anyone with this link can    │
│ join until you turn it off.  │
│ [Invite settings]            │
└──────────────────────────────┘
```

Rules:

- QR code always has a human-copyable link alternative.
- Copy action produces a small “Invite link copied” confirmation.
- Hosts see expiration, use limit, and active/revoked state in Invite settings.
- Rotating/revoking an invite uses a confirmation dialog explaining that old links stop working.
- Never embed secret tokens in visible UI beyond the shareable link/QR itself.

### 9.4 Join invitation

**Purpose:** Convert a scan into confident membership.

Screen order:

1. Space preview: cover, title, host display name, purpose/date, people count range, privacy reassurance.
2. Identity: display-name field; optional avatar. If signed in, prefill and allow edit.
3. Clear primary action: **Join Space**.
4. On success, show a lightweight arrival moment: “You’re in Mount Abu Trip” with two immediate choices: **See what’s happening** and **Share something**.

Invalid/revoked/expired invite states must be specific:

- “This invite has expired.”
- “This invite is no longer active.”
- “This Space has reached its invite limit.”

Each gives a non-technical next step: “Ask the host for a new link.”

### 9.5 Space Home — Activity

**Purpose:** Be the group’s shared present-tense view.

Top area:

- Space title and compact purpose/dates.
- Status chip: `Connected`, `Reconnecting`, or `Offline`.
- Member summary: avatar stack + “8 people”.
- Prominent contextual composer/trigger: **Share something with the group**.

Timeline card hierarchy:

1. High-value active content: a fresh poll, direct transfer request, or pending item needing attention.
2. Human actions: “Riya added 3 photos”, “Dev created a checklist”.
3. Messages may appear as compact summary cards on Home but full conversation belongs in Chat.
4. System notices are quiet and only shown when helpful (e.g., “An invite link was rotated” for the host).

Timeline behavior:

- New content appears live without jarring scroll jumps. If the user is reading older activity, show “3 new updates” pill to jump down.
- Filters: `All`, `Photos & files`, `Decisions`, `People` (desktop/in a sheet on phone). Do not expose filters until there is enough content to justify them.
- Each card leads to its source context: Gallery, Chat, Poll, or Checklist.

**First-use empty state:**

> Your Space is ready. Invite people, then share the first thing that matters here.

Actions: **Invite people** (primary) and **Share something** (secondary).

### 9.6 Share action sheet

Share is a key product moment. It opens from the Home trigger, gallery, and floating action button.

```text
Share with Mount Abu Trip

  [ Photo or video ]   [ File ]
  [ Message ]          [ Poll ]
  [ Checklist ]

  ───────────────
  Send directly to someone
  Fast transfer between available people
```

Rules:

- The first five actions are always visible and simple.
- `Send directly to someone` is visually secondary but distinctive, using a small connection icon and one-sentence explanation.
- No technical jargon in the first level of the sheet.
- If offline, keep actions that can be queued enabled and label them “Will send when you’re back online.” Disable direct transfer with a reason.
- If a Space is completed, replace the action sheet with a short read-only explanation and link to export/gallery.

### 9.7 Chat

**Purpose:** A focused group conversation, not the entire product.

Layout:

- Chronological message list grouped by sender/time.
- Day dividers and “new messages” divider.
- Composer anchored above phone navigation / desktop bottom edge.
- Attachment control opens the relevant Share flow; never silently uploads a chosen file.

Message state language:

| State   | Visual treatment                     | Text/interaction                                   |
| ------- | ------------------------------------ | -------------------------------------------------- |
| Sending | Subtle progress/dots by own message  | “Sending…”                                         |
| Queued  | Warning icon + no alarm color alone  | “Will send when you’re online” + retry/cancel menu |
| Sent    | No redundant label for every message | Timestamp only                                     |
| Failed  | Inline error with action             | “Couldn’t send. Retry”                             |
| Removed | Quiet placeholder                    | “Message removed” if audit policy requires it      |

MVP supports text only in chat messages. Rich reactions, threads, read receipts, and typing indicators are deferred. Presence belongs in People, not a constantly animated chat list.

### 9.8 Gallery and file browser

**Purpose:** Make shared content easy to browse, identify, and retrieve.

Desktop: responsive grid with media thumbnails and file cards. Phone: two-column media grid; files appear in a clearly labeled section/filter.

Filters:

- `All`
- `Photos`
- `Videos`
- `Files`
- `From me`

Each tile includes:

- preview or file-type icon;
- optional caption/file name (truncate safely);
- contributor name;
- date/time;
- ready/uploading/failed state where relevant.

Selecting a tile opens a full-screen/lightbox detail with:

- larger preview;
- contributor and timestamp;
- download action if authorized;
- share-to-Space context or direct-send action where relevant;
- close/back affordance reachable with keyboard and touch.

**Upload states:**

- Before selection: regular Share action.
- Uploading: per-file progress, cancel, safely continue other app use.
- Processing: “Preparing preview…”; original remains clearly not yet available if that is true.
- Ready: normal gallery display.
- Failed: inline retry or remove; no ambiguous invisible loss.

### 9.9 Polls

Polls should make group decisions feel lightweight.

Create poll sheet:

- Question (required)
- 2–10 options (minimum two visible initially)
- Optional close time
- Toggle: allow one choice only (MVP default and only supported behavior; hide toggle if no multiple-choice implementation)
- **Create poll**

Poll card:

```text
When should we leave?
● 7:00 AM       3 votes   [=====     ]
○ 8:00 AM       5 votes   [========  ]
○ After breakfast 1 vote  [=         ]

You voted: 8:00 AM       9 people voted
```

Rules:

- Vote rows are full-width touch targets.
- Results update live with a subtle number/bar transition; do not make the page jump.
- The user’s selected vote is explicit.
- Closed polls show “Final result” and no interactive controls.
- If an offline vote is queued, show it as “Your vote will be sent when you reconnect,” not as counted.

### 9.10 Checklists

**Purpose:** Let a group coordinate small shared responsibilities without becoming a complex task-management system.

Checklist view:

- Title and progress (for example `4 of 7 done`).
- Item rows with large checkbox, item text, optional assignee avatar/name, and overflow menu.
- Inline add-item input at the bottom; pressing Enter/Add creates an item.
- Recent editor/change information in a quiet subtitle when useful.

Rules:

- A checkbox toggle is optimistic but visibly returns to prior state with explanation if rejected.
- Concurrent changes must not silently erase typed item text. Use conflict sheet: “This item changed while you were editing. Keep yours as a new item or use the latest version.”
- Do not add due dates, complex projects, or nested subtasks in the MVP.

### 9.11 People and presence

**Purpose:** Make the Space feel inhabited and make basic group management clear.

Header: `People (8)` with a compact count of `here now` only when meaningful.

Member rows include avatar, display name, role (where appropriate), and accessible presence state.

| Presence     | Appearance                                                                | Meaning                              |
| ------------ | ------------------------------------------------------------------------- | ------------------------------------ |
| Here         | Green dot + “Here now” (label readable in detail)                         | Active/recent client connection      |
| Reconnecting | Neutral/amber animated but reduced-motion-safe indicator + “Reconnecting” | Client connection may return shortly |
| Away         | Muted dot + “Last seen …” if enabled                                      | Not currently active                 |
| Offline      | Muted dot + “Offline”                                                     | No recent presence lease             |

Host-only row menu: change role if supported, remove member. Removal requires confirmation naming the person and states that they lose future access. Invite control remains at top for hosts.

Privacy: Do not expose device details, IP addresses, or exact presence timestamps to ordinary members. A participant decides whether to reveal an avatar; a default initial-based avatar is valid.

### 9.12 Direct transfer

This flow is where Mosaic’s device cooperation becomes visible. It must be comprehensible to a non-technical participant.

#### Sender flow

1. Select **Send directly to someone** from Share.
2. Choose a file. Show name, size, and a note: “This sends from your device to theirs when a direct connection is available.”
3. Select a person from an availability-aware list.
4. Confirm: **Ask [Name] to receive**.
5. Sender sees `Waiting for [Name]` with cancel option.
6. Once accepted, show a focused progress screen that can minimize into a transfer chip.

#### Recipient request

```text
Riya wants to send you
campus-map.pdf · 12.4 MB

Directly from their device to yours.

[Decline]                 [Accept]
```

The request states the sender and file size before consent. No direct browser connection is attempted until acceptance.

#### Progress state

```text
Sending directly to Riya

campus-map.pdf
████████░░░░░░  62% · 7.8 MB of 12.4 MB

Keep this tab open until it finishes.
[Minimize]                              [Cancel]
```

Use a verb based on user role: `Sending` vs `Receiving`. Screen-reader text announces meaningful progress at restrained intervals, not every chunk.

#### Outcome states

| Outcome                | Copy                                               | Primary action                      |
| ---------------------- | -------------------------------------------------- | ----------------------------------- |
| Complete               | “Sent directly to Riya” / “Received from Riya”     | Done, optionally View file          |
| Recipient declines     | “Riya declined this transfer.”                     | Close                               |
| Connection unavailable | “A direct connection couldn’t be made.”            | **Share through the Space instead** |
| Interrupted            | “Transfer paused because the connection was lost.” | Retry                               |
| Verification failed    | “The file didn’t arrive correctly.”                | Retry                               |
| Cancelled              | “Transfer cancelled.”                              | Close                               |

The transfer chip, available in the header/Share sheet while active, displays a text label and progress. It never relies only on an animation or color.

### 9.13 Connectivity and offline states

Connectivity must be a persistent, calm part of the experience.

| State        | Header chip                                                 | Banner/action behavior                                                                                |
| ------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Connected    | `Connected` may collapse to a dot after initial reassurance | No persistent banner                                                                                  |
| Reconnecting | `Reconnecting`                                              | Thin banner: “Trying to reconnect. Your drafts are safe.”                                             |
| Offline      | `Offline`                                                   | Banner: “You’re offline. Supported changes will send when you reconnect.” Include `View queued items` |
| Back online  | Brief `Back online` confirmation                            | Outbox begins; show a compact “Sending 3 saved changes…” item if needed                               |
| Sync issue   | `Needs attention`                                           | In-context list of failed/rejected actions with specific retry/resolve controls                       |

Do not use a generic toast as the only offline indication. Do not block browsing already-cached Space content merely because connection is lost.

### 9.14 Queued changes panel

Opened from the offline banner or user profile/Space menu.

Shows a plain list:

```text
Saved changes
• Message: “Meet at 7?” — waiting for connection
• Photo: IMG_4012.jpg — upload paused at 42%
• Vote: 8:00 AM — waiting for connection

[Retry all]    [Discard selected]
```

- Distinguish safe queued actions from actions that cannot be queued (such as live direct transfer).
- Discarding a draft/queued action requires confirmation if it would lose user-entered content.
- Failed actions say why and retain recoverable input where possible.

### 9.15 Space settings and completion

Settings are separated into clear groups: `Space details`, `Invites`, `People`, `Privacy & retention`, and `Danger zone`.

For MVP, only the host sees `Complete Space`.

Completion flow:

1. Host selects **Complete Space**.
2. Dialog explains: “People can still look back at what was shared, but new messages, uploads, polls, and checklists will be closed.”
3. Host confirms by entering/confirming the Space name for an irreversible status change.
4. Completed state replaces contribution controls with `View summary` and `Download your content` where available.

The app must not frame completion as deletion. Archiving/deletion and retention controls are separate, more explicit decisions.

### 9.16 Completed Space / Memory view

**Purpose:** Make an ended Space useful without prematurely building the full AI MemoryBox concept.

Content:

- Cover, title, dates, participant count.
- Simple stats: photos/files shared, polls decided, checklists completed.
- Featured/recent gallery strip.
- Chronological highlights from activity.
- Actions: **Browse gallery**, **View activity**, **Download your content**.

Avoid claiming an automatically generated “memory” in MVP. Phase 3 can add curated/AI-assisted stories after consent design is complete.

## 10. State model and feedback rules

### 10.1 Status hierarchy

Use feedback at the smallest level that is still visible:

1. **Field-level** validation for input mistakes.
2. **Component-level** status for upload, message, vote, or transfer progress.
3. **Page-level** empty/offline/permission states.
4. **App-level** banner only for connectivity, session, or a broad outage.
5. **Toast** only for successful low-risk confirmations or a shortcut to an already-visible status.

### 10.2 Error writing pattern

```text
What happened → what remains safe → useful next action
```

Examples:

- “Couldn’t upload this photo. It’s still on your device. Try again.”
- “This invite is no longer active. Ask the host for a new link.”
- “The checklist changed while you were editing. Your text is saved below.”
- “Direct connection unavailable. You can share this through the Space instead.”

Never show raw error codes, browser console details, or “Something went wrong” without a contextual recovery path.

### 10.3 Loading rules

- Use skeletons for anticipated content lists/grids.
- Buttons show a local spinner and retain their label or use a clear action form (for example “Creating Space…”).
- Long operations must surface progress or a stable background/minimize state.
- If a request exceeds a reasonable threshold, show a human explanation and cancel/retry route.

## 11. Permissions and privacy UX

Mosaic asks late, explains first, and gives a non-blocking alternative when possible.

| Capability         | When to ask                                               | Pre-permission explanation                                                 | Fallback                |
| ------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------- |
| Camera             | User selects Take photo                                   | “Allow camera access to add a photo to this Space.”                        | Choose from files       |
| Files              | User selects file/media share                             | “Choose what you want to share. Mosaic only uploads the files you select.” | Cancel                  |
| Notifications      | After user has joined/used a Space, never at first launch | “Get a heads-up when your group needs you.”                                | Keep notifications off  |
| Location (Phase 2) | User explicitly opens group map/shares location           | “Share your location with this Space while this page is open.”             | Use map without sharing |
| Peer connection    | Recipient accepts direct transfer                         | “This lets [name] send this selected file directly to you.”                | Decline/use Space share |

If the browser denies a permission, show instructions appropriate to the platform only when needed; do not dump universal technical steps prematurely.

## 12. Accessibility requirements

The MVP must meet WCAG 2.2 AA for core workflows where technically feasible.

### Required behaviors

- All functionality works with keyboard alone, including menus, sheets, QR-link alternatives, gallery lightbox, polls, checklists, and transfer controls.
- All controls have programmatic names; icon-only controls include accessible labels/tooltips.
- Focus moves predictably into dialogs/sheets and returns to the invoking control when closed.
- Status changes use appropriate live regions: assertive only for critical failures; polite for messages, upload completion, and connection changes.
- Color contrast meets AA: 4.5:1 for normal text and meaningful control text; non-text UI contrast at least 3:1.
- Presence, success, queued, and failure states use text/icon/shape as well as color.
- Media thumbnails have meaningful alt text where context exists; decorative cover art has empty alt text.
- Support 200% browser zoom/reflow without losing core actions or requiring two-dimensional scrolling at common viewports.
- Respect `prefers-reduced-motion`; avoid auto-playing media and gratuitous animations.
- Errors identify affected field/action and provide recovery.

## 13. Responsive behavior matrix

| Feature         | Compact phone                            | Desktop                                        |
| --------------- | ---------------------------------------- | ---------------------------------------------- |
| Navigation      | Bottom tabs + floating Share             | Persistent left sidebar + header controls      |
| People          | Dedicated destination/sheet              | Optional right rail + dedicated destination    |
| Share           | Full-height action sheet                 | Popover or modal, depending on flow complexity |
| Create/join     | Single-column full screen                | Centered narrow form/card                      |
| Timeline        | One-column, full-width cards             | Centered reading column with context rail      |
| Gallery         | Two-column grid / list toggle            | Adaptive 3–5 column grid                       |
| Direct transfer | Full-screen focused state; minimize chip | Side panel/dialog; persistent header chip      |
| Settings        | Full-screen route                        | Two-column settings layout where useful        |

No core decision, invitation, gallery action, or transfer control may be available on desktop only.

## 14. Design tokens for implementation

Implement semantic token names at the design-system level. Initial values can evolve without mass component rewrites.

```text
--mosaic-color-brand-* and --mosaic-color-accent-*
--mosaic-color-text-* and --mosaic-color-surface-*
--mosaic-color-action-* and --mosaic-color-border-*
--mosaic-color-status-success / warning / danger / info / online / offline / pending
--mosaic-font-* / --mosaic-font-size-* / --mosaic-font-weight-* / --mosaic-line-height-*
--mosaic-space-1 through --mosaic-space-12
--mosaic-control-height-sm / md / lg
--mosaic-radius-sm / md / lg / xl / full
--mosaic-shadow-sm / md / lg / xl
--mosaic-z-base / header / nav / sheet / modal / popover / toast
--mosaic-layout-content / space
--mosaic-breakpoint-compact / tablet / desktop
--mosaic-motion-fast / standard / slow and --mosaic-ease-standard
```

Components should accept semantic variants (`primary`, `secondary`, `ghost`, `subtle`, `danger`, `success`) rather than color props. Use CSS logical properties to make future localization/RTL support possible.

## 15. Analytics and UX instrumentation

Product analytics must be privacy-preserving and measure outcomes, not private content. Do not record message text, file names, invite tokens, precise locations, or raw peer signal data.

Suggested events:

```text
space_create_started / space_created
invite_opened / invite_copied / join_started / join_completed / join_failed
share_sheet_opened / artifact_share_started / artifact_share_completed / artifact_share_failed
poll_created / poll_voted
checklist_created / checklist_item_toggled
realtime_reconnecting / offline_shown / queued_action_created / queued_action_resolved
direct_transfer_requested / accepted / declined / connected / completed / failed (reason bucket only)
space_completed / export_requested
```

Instrument funnel steps with anonymous/authorized IDs only as retention policy permits. Review all analytics fields for data minimization before release.

## 16. Usability acceptance criteria

The design is ready for implementation only when prototypes or implemented flows demonstrate the following.

1. A first-time participant can join from a QR link, provide a name, and find the group’s activity without explanation.
2. A host can create a Space and put an invitation in front of a group within one minute.
3. On a 360 px-wide phone, a participant can share a photo, send a message, vote, and find People without horizontal overflow or hidden controls.
4. Test participants can correctly distinguish a Space upload from a direct transfer before confirming either.
5. A participant experiencing lost connectivity understands that their draft/action is saved or not saved, and knows what will happen next.
6. A recipient understands the sender, filename, file size, and direct-transfer consequence before accepting.
7. A keyboard-only user can create/join a Space, send a message, vote, update a checklist, open/close the gallery, and cancel a transfer.
8. A completed Space clearly communicates that it is read-only and still lets members find their media and activity.

## 17. Handoff instructions for implementation agents

- Build and test the Space shell, navigation, status components, and responsive behavior before implementing feature-specific pages.
- Reuse the component inventory; do not create one-off button/status patterns inside individual features.
- Connect every UI status to a real domain/transport state from `SYSTEM_DESIGN.md`. Do not hard-code “Connected,” “Sent,” or P2P success visuals.
- Implement pending, queued, failure, permission-denied, and empty states alongside the happy path, not as a later polish task.
- Keep technical diagnostics behind a clearly labeled optional “Connection details” expansion, never in primary participant flows.
- Preserve accessibility semantics and keyboard behavior through all component abstractions.
- If a technical constraint changes a user-visible behavior, update this specification and the product/system specifications together.

---

## 18. Event OS navigation and workflows

The Event OS is a Space destination with six URL-backed sections: Overview & updates, Schedule, Itinerary, Expenses & money, Places & attendance, and Safety & emergency. The Space route uses `tab=event`; `event_section` selects a non-overview section and is omitted for Overview. Section changes use browser history, preserve unrelated query parameters, and can be refreshed or revisited with Back and Forward.

After a member opens Event OS, keep its component mounted while they move to another Space destination. This preserves unfinished, in-memory form values for the current Space. Do not persist these drafts across refreshes or to browser storage. Reload Event OS data when the member returns. Clear location-sharing consent when leaving Places or Event OS so consent is required again for a later session.

On desktop, show the six sections in a compact three-column grid; use a two-column grid on tablet and a full-width section selector on phones. Keep the Space navigation as the outer navigation layer.

Schedule groups chronological activities by date and shows local start/end times with their time-zone label, readable status text, venue/address, description, and an organizer name when the existing Space membership data resolves it. Keep RSVP totals and the member's current RSVP with the existing schedule controls. Itinerary groups stops by day and preserves their order, showing available arrival/departure times, destination/address, transport mode, and notes. On phones, schedule details and RSVP controls remain readable without narrow flex columns, and the final itinerary stop can scroll clear of the fixed bottom navigation.

Connect existing data with direct paths: schedule entries link to itinerary and meeting points; RSVP totals appear with schedule entries; meeting points show recent check-ins; the Safety section links back to Places and check-ins; the overview links pending tasks and decisions to the Space organizer; recorded expenses reuse the existing expense summary and link to the Space bill-splitting view. Show the latest existing announcement artifact on the overview and provide a route to Space activity. Do not copy any of these records into a second store.

Event OS data requests load independently. If a section request fails, show a section-level error with retry and do not describe missing data as an empty section. Show in-page success or error feedback for mutations. Completed Spaces hide or disable mutations, while members may still stop their own active location-sharing session.

The location-session controls require an explicit, per-session consent checkbox and never request browser GPS permission. The current Event OS control starts a two-hour session and shows which members have an active session; it does not send or display coordinates. Label this status as a session, not live location. A future coordinate-sharing flow must add a clear browser-permission prompt, recipient visibility rules, and an explicit stop/expiry experience before it can be described as live location sharing.

### Logistics & Money presentation

Shared bill views show the total once, the recorded date and payer, item prices and claimant names when present, member paid/share amounts from the existing breakdown, and suggested settlements with visible pending or settled text. Use restrained status styling and do not imply that a transfer occurred until its existing settlement state says so. Expense summaries show each recorded amount in its recorded currency, with payer, date, participants, and notes when available; explain the sign convention for net balances in text. Keep loading, unavailable/retry, and genuine empty states distinct. Expense and food-run forms identify required and optional fields, preserve existing validation and submission behavior, keep dialogs scrollable within the viewport, and provide keyboard-operable checklist states.

## 19. Public Event discovery and organizer workflow

Public Events and private Spaces are different product units. The Create route presents separate choices for “Create a Space” and “Create a public Event.” Creating a public Event never creates, publishes, or changes access to a Space. An organizer may optionally select one of their own host-managed Spaces as a private planning link; visitors never see the identifier or Space contents.

Discover is `/discover`. Its header explains that these are public Events and that location can be entered manually without granting GPS permission. Search supports title/description, city, category values returned by the API, upcoming/past/all timeframe, optional start-date range, and bounded pagination. Omit a featured area until actual featured data exists. Cards show event title, short description, date/time with time-zone label, venue/city, category, organizer, and current status. Do not show fabricated cards, attendee counts, or Space data. A neutral branded event illustration is used until there is a public-safe cover asset flow.

Public details use `/events/[slug]`. Show title, category/tags, description, date/time in the Event's time zone, location, organizer display name, and status (`Upcoming`, `Ongoing`, `Completed`, or `Cancelled`). Include a share action using the platform share sheet when available and clipboard fallback. Draft, unpublished, private, and missing Events share an unavailable state. Do not reveal an associated Space, offer to join it, or imply that a public Event grants Space access.

Organizer routes are `/events/create`, `/events/mine`, and `/events/manage/[id]`. Creation saves as a draft; an authorized owner can review/edit, publish, unpublish, or cancel. Edits to a published Event update its public details immediately. The manage form exposes optional private Space association only from that organizer's host-managed Spaces. Private/draft Events appear only in organizer views. Include inline loading, empty, validation, save, permission, and retry states. The public catalog and detail pages remain usable when signed out; organizer actions require a registered account.

Use existing design tokens and components, with one column at phone width and two/three columns as space allows. Keep filters stacked at 320–360px with no horizontal scroll. Form and catalog controls need visible labels, keyboard focus, text status cues, and accessible request feedback. Stage 5 intentionally omitted registration; Stage 6 defines the registration and attendee workflows below. Do not add paid tickets, payments, GPS discovery, or live tracking in this stage.

## 20. Event registration and My Plans (Stage 6)

The public Event detail page shows whether registration is open and whether requests need organizer review. Registration is free and closes when the Event starts. Signed-out visitors are prompted to sign in; guest sessions cannot register. The confirmation action explains whether the user is registering immediately or requesting approval. Show pending, registered, rejected, cancelled, closed, and Event-cancelled states as text as well as color. Attendees can cancel pending/confirmed registrations before the Event starts; a cancelled or rejected record is retained and cannot be reopened. Failed requests show an explicit retry state; they are not queued for automatic offline delivery.

My Plans uses only the current user's registration API, with separate Upcoming, Pending, Past, and Cancelled sections and paginated Event cards. Each card shows title, Event-local date/time, location when provided, organizer display name, registration status, and a link to the public Event. Loading, failure/retry, signed-out, guest-account, and no-registration states remain distinct. Do not render another attendee's data or pull a full attendee list into My Plans.

The Event organizer page includes a paginated registration manager with server-backed totals and statuses. It shows attendee display name, registration date, and status only; it does not show attendee email. Approval controls appear for pending requests and confirmation is required before an organizer cancels an attendee. This workflow does not expose private Space content or membership. Registration status and cancellation feedback are shown in the Event and My Plans flows; the existing notification view is Space-scoped and does not receive Event registration notices.

## 21. Event ticket purchase and validation (Stage 7)

The public Event detail screen adds ticket options with name, description, INR price, availability, sale status, and a quantity selector bounded by server limits. Before a free ticket claim, show the selected types, quantities, unit prices, subtotal, and total. A free claim immediately issues an order and individual tickets; it does not imitate checkout or ask for payment. Paid ticket prices may be listed, but when a provider is not configured the screen states that paid checkout is unavailable and disables the action. Never display a success state before the server issues the ticket.

My Plans retains registration status groups and adds dedicated Tickets and Orders sections. Ticket cards show Event, ticket type, status, reference, and an open-ticket action. Ticket detail loads from the account API after refresh and shows Event/time/location, order reference, ticket status, and QR credential only while the ticket remains usable. Ticket detail also explains used, revoked, and cancelled-Event states. Never expose another attendee's ticket or payment reference.

Organizer Event management adds ticket type creation/editing, INR price, quantity, limits, sales dates, enable/disable control, inventory and sales totals, issued-ticket list, revocation for unused free tickets, and a link to validation. Confirmation is required before revocation. The dedicated validator page requests camera permission only after the organizer presses “Use camera”. Use native QR detection when available, show unsupported/denied permission feedback, and always provide a manual code field. Successful scans immediately record entry and show clear text outcomes for invalid, wrong-Event, used, revoked, and cancelled-Event tickets. Validation is available only to the Event organizer.

Show loading, empty, error/retry, signed-out, guest, success, and unavailable states inline. Checkout and validation mutations store a stable retry ID before the request and reuse it after an interrupted response; they are never queued for background offline delivery. Keep fees and taxes absent until a real calculation policy exists. This stage adds no refund, transfer, seat, or resale controls.

## Appendix: The visual promise

When people are together, Mosaic should make the shared moment feel more connected—not more managed. A person should be able to scan, join, see their friends arrive, add a photo or decision, watch it become part of a common story, and trust the interface even when the network is imperfect. That feeling is the benchmark for every screen and state.
