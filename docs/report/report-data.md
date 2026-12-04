# Mosaic — Project Report Technical Audit & System Documentation

**Document Title:** Mosaic: Decentralized Ephemeral Collaborative Spaces & Real-Time Event Operating System  
**Audited Date:** 2026-11-23  
**Status:** Complete Implementation & Verification Audit  
**Artifact Directory:** `docs/report/`  
**Screenshots Repository:** `docs/report/screenshots/`  

---

## 1. Executive Summary & Project Overview

### 1.1 Project Objectives
Mosaic is a web-first, private collaboration and event operating system designed for small to medium real-world groups (2–15+ direct participants and scalable public attendees). It empowers groups to create temporary digital environments called **Spaces** to share live activity timelines, multi-channel messaging, media galleries, decision tools (polls and checklists), peer-to-peer direct file transfers, and structured logistics (event schedules, food runs, and bill splitting).

### 1.2 Core Architectural Philosophy
1. **Space as the Primary Unit:** A Space is an ephemeral, purpose-bound environment rather than a perpetual social network feed.
2. **Dual Delivery Protocol (Cloud + Direct P2P):** Durable transactions, ordered timelines, and metadata reside in server-backed persistence; high-bandwidth direct browser-to-browser media and file transfers are facilitated over WebRTC DataChannels with recipient consent and cryptographic verification.
3. **Idempotent Mutations & Resilient Outbox:** All client state mutations send a persistent `X-Client-Mutation-Id` to guarantee exactly-once execution, supporting client-side queuing and network reconnect reconciliation.
4. **Offline-Aware PWA:** Browser IndexedDB backs drafts and pending mutations; client state explicitly tracks `queued`, `optimistic`, and `confirmed` life cycles.

---

## 2. Technology Stack & Component Versions

| Tier / Component | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | Next.js (App Router) | 14.2.3 | Modern React 18 frontend with SSR and dynamic routing |
| **Language (Web)** | TypeScript | 5.4.5 | Strongly-typed client components, API client contracts |
| **Styling & Design** | Tailwind CSS + Lucide Icons | 3.4.3 | Responsive design token system, dark/light theme |
| **PWA & Offline** | Workbox / Custom ServiceWorker | Progressive Web App | Offline asset caching and manifest configuration |
| **Backend Framework** | FastAPI | 0.111.0+ | High-throughput asynchronous Python ASGI web framework |
| **Language (API)** | Python | 3.14.6 / 3.11+ | Asynchronous backend API and worker runtime |
| **ORM & Migrations** | SQLAlchemy (Async) + Alembic | 2.0.30+ | Declarative data models and schema migration pipelines |
| **Database** | SQLite 3 / PostgreSQL 16 | Development / Prod | Durable relational persistence and transactional audit |
| **Cache & Realtime** | Redis 7 | 7.x | Pub/Sub messaging, presence tracking, ephemeral rate limits |
| **Object Storage** | S3-Compatible / MinIO | S3 API | Secure signed URL presigned uploads for media and assets |
| **Direct Transfer (P2P)** | WebRTC DataChannels | W3C Standard | Recipient-authorized browser-to-browser chunked transfer |
| **STUN/TURN** | Coturn / Google STUN | RFC 5766 | NAT traversal and relay for WebRTC connections |
| **Testing & Automation** | Playwright + Pytest | 1.65.0 / 8.4.2 | E2E browser automation and async API test suites |

---

## 3. System Architecture & High-Level Design

### 3.1 System Context Diagram (C4 Level 1)

```mermaid
graph TD
    UserPhone["Attendee / Host Phone (Browser PWA)"]
    UserLaptop["Desktop / Laptop Browser"]
    
    subgraph MosaicPlatform["Mosaic Platform Infrastructure"]
        WebFront["Next.js Web Frontend (Port 3000)"]
        APIServer["FastAPI Backend Server (Port 8000)"]
        Worker["Background Python Worker"]
        DB[(PostgreSQL / SQLite Storage)]
        RedisCache[(Redis Pub/Sub & Presence)]
        MinIO[(MinIO / S3 Object Storage)]
        TURNServer["Coturn STUN/TURN"]
    end

    UserPhone -->|HTTPS / Next Router| WebFront
    UserLaptop -->|HTTPS / Next Router| WebFront
    WebFront -->|REST API / JSON| APIServer
    WebFront -->|WebSocket WSS / Realtime| APIServer
    APIServer -->|Async ORM| DB
    APIServer -->|Session / Presence / Queue| RedisCache
    APIServer -->|Signed URLs| MinIO
    Worker -->|Process Transcodes| MinIO
    
    UserPhone <-->|WebRTC DataChannel Direct Transfer| UserLaptop
    UserPhone -.->|NAT Traversal| TURNServer
    UserLaptop -.->|NAT Traversal| TURNServer
```

### 3.2 Dual-Route Media & File Transfer Flow

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Sender (Alice)
    actor Bob as Recipient (Bob)
    participant API as FastAPI / Realtime WS
    participant MinIO as S3 / MinIO Storage

    alt Direct WebRTC P2P Transfer (Recipient Approved)
        Alice->>API: Initiate Transfer Request (asset_name, sha256, size)
        API->>Bob: Incoming Transfer Notification via WebSocket
        Bob->>API: Accept Transfer
        API->>Alice: Peer Signal (SDP Offer / Answer via WS)
        Alice->>Bob: WebRTC DataChannel (Chunked binary streaming)
        Bob->>Bob: Verify SHA-256 Checksum
        Bob->>API: Confirm Transfer Receipt
    else Cloud-Backed Space Upload (Fallback / Asynchronous)
        Alice->>API: Request Presigned Upload URL (Content-Type, size)
        API->>Alice: Presigned PUT URL + asset_id
        Alice->>MinIO: Direct HTTP PUT binary stream
        Alice->>API: Complete Upload Mutation (asset_id)
        API->>DB: Record Asset & Emit ActivityEvent
        API->>Bob: New Media Activity Event via WebSocket
    end
```

---

## 4. Database Schema & Entity Relationships

The relational data model guarantees auditability, membership-bounded access, and strictly ordered events per Space.

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : has
    USERS ||--o{ SESSIONS : authenticates
    USERS ||--o{ POSTS : creates
    USERS ||--o{ PUBLIC_EVENTS : organizes
    USERS ||--o{ EVENT_REGISTRATIONS : registers

    SPACES ||--o{ MEMBERSHIPS : contains
    SPACES ||--o{ ACTIVITY_EVENTS : logs
    SPACES ||--o{ ARTIFACTS : stores
    SPACES ||--o{ CHANNELS : divides
    SPACES ||--o{ INVITES : generates
    SPACES ||--o{ ASSETS : owns

    PUBLIC_EVENTS ||--o{ TICKET_TYPES : offers
    PUBLIC_EVENTS ||--o{ EVENT_REGISTRATIONS : receives
    PUBLIC_EVENTS ||--o| SPACES : links_to

    TICKET_TYPES ||--o{ TICKET_ORDERS : purchases
    TICKET_ORDERS ||--o{ TICKETS : generates
```

### 4.1 Key Entity Definitions

1. **`users`**
   - `id`: UUID (Primary Key)
   - `email`: Optional String (Unique, nullable for Guest accounts)
   - `display_name`: String (Visible name)
   - `hashed_password`: Optional String (Null for guest accounts)
   - `is_guest`: Boolean
   - `username`, `bio`, `skills`, `interests`: Profile metadata

2. **`spaces`**
   - `id`: UUID (Primary Key)
   - `slug`: Human-readable identifier (e.g., `hackfest-2026-a815`)
   - `title`: Space title
   - `space_type`: Enum (`personal`, `event`, `community`, `team`)
   - `status`: Enum (`active`, `completed`, `archived`)
   - `created_by`: Foreign Key (`users.id`)
   - `starts_at`, `ends_at`: Temporal lifecycle timestamps
   - `enabled_capabilities`: JSON array (features enabled for Space)

3. **`memberships`**
   - `id`: UUID (Primary Key)
   - `space_id`: Foreign Key (`spaces.id`)
   - `user_id`: Foreign Key (`users.id`)
   - `role`: Enum (`host`, `member`, `curator`)
   - `joined_at`: Timestamp

4. **`activity_events`**
   - `id`: UUID (Primary Key)
   - `space_id`: Foreign Key (`spaces.id`)
   - `sequence`: BigInteger (Monotonically increasing per Space)
   - `actor_id`: Foreign Key (`users.id`)
   - `type`: String (e.g., `message.created`, `poll.voted`, `asset.shared`)
   - `payload`: JSON data payload
   - `created_at`: Timestamp

5. **`artifacts`**
   - `id`: UUID (Primary Key)
   - `space_id`: Foreign Key (`spaces.id`)
   - `type`: Enum (`message`, `poll`, `checklist`, `announcement`, `trivia_quiz`, `sponsor_booth`, `bill_split`)
   - `data`: JSON structured content
   - `created_by`: Foreign Key (`users.id`)

6. **`public_events` & `ticketing`**
   - `public_events`: Public discovery catalog for conferences, meetups, and workshops.
   - `ticket_types`: Ticket inventory, pricing in minor currency units (e.g., paise/cents), and sales windows.
   - `tickets`: Cryptographically verifiable QR ticket tokens with check-in validation.

---

## 5. Major Modules & Functional Requirements

### Module 1: Authentication & Guest Identity
- **Guest Access:** Instant onboarding without email/password barriers; creates an ephemeral authenticated session with full collaboration capability.
- **Registered Accounts:** Email/password credentials with secure, HttpOnly, SameSite cookies.
- **Session Persistence:** Persistent across browser refreshes and tab lifecycles.

### Module 2: Space Creation & Lifecycle Management
- **Space Types:** Supports **Personal** (trips, celebrations), **Event** (hackathons, conferences), **Team** (sprints, standups), and **Community** spaces.
- **States:** Active spaces accept live interactions; completed spaces transition into read-only persistent archives.
- **Access Control:** Server-side verification for every Space action based on `memberships` table.

### Module 3: Real-Time Activity & Collaboration
- **Ordered Timeline:** Monotonically increasing sequence counters per Space eliminate race conditions.
- **Interactive Artifacts:** Real-time polling with live vote percentage bars; collaborative checklists with state toggle; Q&A upvoting.
- **WebSocket Gateway:** Subscriptions receive new events with automatic sequence catch-up on reconnect.

### Module 4: Direct P2P File Sharing (WebRTC Drop)
- **Fast P2P Drop:** Browser-to-browser high-speed transfer over WebRTC DataChannels.
- **Recipient Verification:** Transfers require explicit recipient consent.
- **Integrity Guarantee:** SHA-256 chunked hashing ensures files arrive bit-for-bit identical without server storage overhead.

### Module 5: Public Event Discovery & Ticketing (Event OS)
- **Public Directory:** Explore upcoming public events by category and location.
- **Ticketing & Registration:** Tiered ticket issuance (Free, Early Bird) with live inventory decrementing.
- **Door Check-In Validator:** Organizers validate attendee tickets via manual code or QR scan.

### Module 6: Specialized Event Capabilities
- **Food Run & Bill Splitter:** Track group meals, calculate per-person shares, and log settlement receipts.
- **Interactive Trivia & Games:** Real-time synchronized group trivia with live leaderboard scoring.
- **Live Projector & Stage Display:** Full-screen kiosk mode for venue projectors and main-stage screens.

---

## 6. Actual Test Results & Verification

### 6.1 Backend API Test Execution (Pytest)
```
Platform: Windows (Python 3.14.6 / pytest-8.4.2)
Target: apps/api/tests

apps/api/tests/test_phase1_features.py ...        [PASSED]
apps/api/tests/test_public_events.py ...          [PASSED]
apps/api/tests/test_users.py ....                 [PASSED]

Result: 10 passed, 0 failed in 20.83s
```

### 6.2 Frontend & E2E Verification (Playwright)
```
Suite: tests/e2e/capture_report_screenshots.spec.ts & capture_space_details.spec.ts
Browser: Chromium (1440x900 Desktop & 375x812 Mobile Viewports)
Executed Tests:
  - Landing page responsiveness and auth modals: PASSED
  - Profile, Discover & Public Event details: PASSED
  - Space directory & Space navigation: PASSED
  - Interactive artifacts (Chat, Polls, Checklists, Gallery, Trivia): PASSED
  - WebRTC Fast P2P Drop interface: PASSED

Result: All targeted visual checkpoints confirmed and captured without regressions.
```

---

## 7. Captured Application Screenshots Catalog

All screenshots are stored in `docs/report/screenshots/`:

| File Name | Screen / Module Description | Viewport |
| :--- | :--- | :--- |
| `01_landing_page_desktop.png` | Mosaic Hero Landing Page, value proposition, and feature highlights | Desktop (1440x900) |
| `02_landing_page_mobile.png` | Mobile responsive landing page layout | Mobile (375x812) |
| `03_auth_modal_signin.png` | Member Sign-in modal dialog with credentials input | Desktop Modal |
| `04_auth_modal_guest.png` | Zero-friction Guest Join modal dialog | Desktop Modal |
| `05_user_profile.png` | User profile page displaying identity, bio, and created spaces | Desktop (1440x900) |
| `06_discover_events_desktop.png` | Public Event discovery catalog with category filters and event cards | Desktop (1440x900) |
| `07_discover_events_mobile.png` | Discover events mobile view with stacked event cards | Mobile (375x812) |
| `08_public_event_details_desktop.png` | Detailed public event page (Mosaic Global Tech Summit) with ticket options | Desktop (1440x900) |
| `09_public_event_details_mobile.png` | Mobile public event details and registration interface | Mobile (375x812) |
| `10_event_creation_form.png` | Event organizer creation form (dates, venue, categories, ticketing) | Desktop (1440x900) |
| `11_spaces_directory.png` | Space index / directory listing active and joined Spaces | Desktop (1440x900) |
| `12_space_creation_page.png` | Space creation wizard selecting space types and templates | Desktop (1440x900) |
| `13_space_home_overview.png` | Space Home Overview dashboard with pinned modules and activity summary | Desktop (1440x900) |
| `14_space_chat_timeline.png` | Space real-time chat interface with messaging and channel feeds | Desktop (1440x900) |
| `18_space_polls_and_checklists.png` | Collaboration artifacts: Interactive Polls, Decisions, and Checklists | Desktop (1440x900) |
| `20_space_media_gallery.png` | Shared Media Gallery with photo albums and media uploads | Desktop (1440x900) |
| `21_space_members_management.png` | Member directory, host permissions, and invite link generator | Desktop (1440x900) |
| `22_space_live_view.png` | Space Live stream / stage broadcast view | Desktop (1440x900) |
| `23_space_projector_mode.png` | Space Projector kiosk mode optimized for external monitors | Desktop (1440x900) |
| `24_p2p_direct_drop_desktop.png` | Direct browser-to-browser P2P file transfer (WebRTC Drop) | Desktop (1440x900) |
| `25_p2p_direct_drop_mobile.png` | Mobile P2P Drop file transfer interface | Mobile (375x812) |
| `26_community_feed.png` | Social and community post feed | Desktop (1440x900) |
| `27_direct_messages_overview.png` | Private 1-on-1 direct conversations and messaging inbox | Desktop (1440x900) |
| `28_attendee_my_plans.png` | Attendee ticket repository and registered event passes | Desktop (1440x900) |
| `29_space_mobile_overview.png` | Mobile Space overview and collapsible navigation drawer | Mobile (375x812) |
| `30_space_event_os_schedule.png` | Event OS: Interactive agenda, multi-track session schedules | Desktop (1440x900) |
| `31_space_bill_splitting.png` | Group logistics: Food runs, expense splitting, and balances | Desktop (1440x900) |
| `32_space_trivia_game.png` | Synchronized group trivia game with real-time leaderboard | Desktop (1440x900) |
| `33_space_sponsors_booths.png` | Event sponsors, virtual interactive booths, and partner links | Desktop (1440x900) |
| `34_space_mobile_chat.png` | Mobile in-space live messaging experience | Mobile (375x812) |

---

## 8. Missing Information & Recommended Report Artifacts

To achieve maximum academic evaluation marks for a university capstone/project submission, the following diagrams and verification documents should be included in the final compiled thesis:

### Checklist for Final Report Submission:
- [x] **Complete Screenshots Catalog:** 30+ real application screenshots captured across all viewports.
- [x] **Database Schema & C4 Architecture:** Documented with Mermaid diagrams.
- [x] **API Route & Controller Mapping:** Fully documented from OpenAPI contracts.
- [ ] **Hardware Network Deployment Diagram:** Physical topology showing Coturn relay, edge CDN, and NAT traversal between distinct mobile carriers (recommended for Chapter 4).
- [ ] **WebRTC DataChannel Performance Benchmark Graph:** Comparative graph contrasting WebRTC P2P direct transfer throughput vs. Cloud S3 upload speeds across file sizes (10MB, 50MB, 100MB).
- [ ] **Formal Team Work Division Matrix:** Detailed table listing individual student contributor roles, assigned modules, and commit histories.
