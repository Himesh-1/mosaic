# Phase 4: Hardware Integration, Advanced P2P & Moonshots

**Status:** Ready for Execution  
**Document Owner:** Senior PM & UI Specialist  
**Target Milestone:** Cutting-Edge Device Capabilities & Offline Resilience  
**Target Completion:** Sprint 4  

---

## 1. Executive Summary

Phase 4 elevates Mosaic from a web application into an extraordinary physical-world companion. By leveraging browser hardware APIs (WebRTC Audio, DeviceOrientation, WebNFC, Service Worker Web Push, and local subnet mesh routing), Mosaic operates seamlessly in challenging environments—such as crowded festivals, remote backcountry campouts, flights, and basement venues—even with zero internet connectivity.

---

## 2. Feature Specifications

### 2.1 Async Voice Notes & Live P2P Walkie-Talkie
- **Target Experience:** Outdoor activities, road trips, sports, festivals.
- **Problem:** Typing text messages while walking, hiking, or driving is dangerous and inconvenient.
- **Specification:**
  - **Async Voice Notes:**
    - Mic button integrated into `ChatComposer.tsx`.
    - Tap or hold to record audio snippet via MediaRecorder API (compressed Opus/WebM audio).
    - Audio waveform preview with recording duration timer and cancel gesture.
    - Inline audio player in chat feed with waveform visualizer, scrubber, and playback speed toggle (1x, 1.5x, 2x).
  - **Live WebRTC Walkie-Talkie (Push-to-Talk):**
    - Instant low-latency peer-to-peer audio channel.
    - Floating tactile **"Hold to Talk"** button in Timeline Hub.
    - While held, streams audio directly to connected peers over WebRTC MediaStream; releases on button release with a subtle radio chirp cue.
    - Visual indicators showing who is currently broadcasting.

---

### 2.2 Gathering Pin & Rendezvous Radar (Compass)
- **Target Experience:** Music festivals, crowded parks, hiking trails, sports stadiums.
- **Problem:** Finding friends in dense crowds or remote areas is frustrating. Traditional map apps leak private location histories, require heavy map downloads, and fail without strong internet.
- **Specification:**
  - Host or member drops a **"Rendezvous Pin"** (or shares temporary proximity with a peer).
  - Browser calculates great-circle distance and relative bearing using HTML5 Geolocation and `DeviceOrientationEvent` (Compass API).
  - **Minimalist Radar Compass UI:**
    - A smooth, gyroscopic compass needle pointing in the real-world direction of the meeting point or peer.
    - Large high-contrast distance counter: *"42 meters away · Northeast"*.
    - **100% Private:** No third-party map SDK (Google/Mapbox), no server location tracking trails, and zero external tile loading.

---

### 2.3 PWA Web Push Notifications
- **Target Experience:** Real-time event coordination when the browser is minimized or the screen is locked.
- **Problem:** Users miss time-sensitive updates (e.g. *"Meet at gate 4 now"*, incoming P2P transfer requests, or poll closings) if their browser tab is in the background.
- **Specification:**
  - Implement Web Push API via Service Worker (`sw.js`) using standard VAPID public keys.
  - **Contextual Permission Flow:** Never prompt on landing. Prompt politely after joining an active Space: *"Enable notifications to get pinged for urgent updates & direct transfers"*.
  - **Notification Categories:**
    - Direct @mentions in chat.
    - Urgent host announcements & cheat-sheet changes.
    - Incoming P2P direct transfer authorization requests.
    - Space auto-destruct 15-minute warning.
  - Clicking notification opens the exact Space and tab immediately.

---

### 2.4 Local Hotspot Offline Mesh (Zero-Internet P2P Mode)
- **Target Experience:** Remote cabins, flights, desert campouts, basement parties, disaster relief.
- **Problem:** When cellular data and internet backhauls fail, cloud-backed apps become completely useless.
- **Specification:**
  - Enables full Space functionality over a local Wi-Fi router, phone hotspot, or portable travel router with **no WAN / internet uplink**.
  - Local peer discovery via local subnet broadcast / mDNS or manual local IP connection (`http://192.168.x.x:3000`).
  - WebSockets and WebRTC DataChannels route directly between local devices on the LAN.
  - Members can chat, share full-resolution photos/videos peer-to-peer, and vote on checklists completely offline.
  - Automatic reconciliation queue: If an internet uplink becomes available later, offline receipts sync to cloud storage if desired.

---

### 2.5 WebNFC Tap-to-Join & Physical Token Pairing
- **Target Experience:** Physical gatherings, parties, conference tables, Airbnb rentals.
- **Problem:** Opening a camera app, focusing on a crumpled QR code, or manually typing a link can be slow.
- **Specification:**
  - Utilizes the WebNFC API (`NDEFReader` / `NDEFWriter`) in compatible mobile browsers.
  - **Tap-to-Join:** Guests tap their phone to an NFC sticker (on a table, coaster, or door) to instantly launch Mosaic and authenticate into the Space.
  - **Host Provisioning Tool:** In the Space Control Hub, hosts can tap **"Write to NFC Tag"** to program blank NTAG213/215 stickers with the encrypted Space invite token in 2 seconds.

---

### 2.6 Mosaic Tiles SDK (Extensible Mini-App Engine)
- **Target Experience:** Community developers, specialized gatherings, power users.
- **Problem:** Every group has unique needs (e.g., poker chip counters, live Spotify queue, tournament brackets, Secret Santa assignments), but bloating core Mosaic with niche tools degrades simplicity.
- **Specification:**
  - Lightweight sandboxed plugin architecture (`<iframe sandbox="allow-scripts">` or Shadow DOM).
  - **Tiles Bridge API (`@mosaic/tiles-sdk`):**
    - Secure `window.postMessage` RPC bridge allowing tiles to read space context, listen to real-time events, and publish mutations under host approval.
  - **Built-in Reference Tiles:**
    1. *Music Queue:* Collaborative song request board.
    2. *Secret Santa / Gift Exchange:* Blind participant pairing.
    3. *Tournament Bracket:* Single-elimination match organizer.

---

## 3. Architecture & Hardware API Impacts

```text
apps/web/
  src/hooks/useVoiceRecorder.ts     # MediaRecorder & Web Audio API
  src/hooks/useWalkieTalkie.ts      # WebRTC MediaStream broadcast
  src/hooks/useRadarCompass.ts      # Geolocation & DeviceOrientation API
  src/hooks/useWebPush.ts           # PushManager & VAPID subscription
  src/hooks/useWebNFC.ts            # NDEFReader & NDEFWriter API
  src/components/audio/             # Voice note composer & waveform player
  src/components/radar/             # Minimalist Radar Compass UI
  src/components/tiles/             # Sandboxed Tile runner container
packages/tiles-sdk/                 # Type-safe developer SDK for mini-apps
apps/api/
  src/routers/push.py               # VAPID notification dispatch endpoint
```

---

## 4. Verification & Acceptance Criteria

1. **Voice Notes:**
   - Recording audio generates a valid Opus blob; playing back shows animated waveform scrubber and supports 1.5x speed.
2. **Radar Compass:**
   - Verifiable on mobile device; rotating phone rotates the compass arrow toward the target coordinate.
3. **PWA Web Push:**
   - Backgrounded browser receives push payload; tapping notification brings window to focus and navigates to the target space.
4. **Local Hotspot Mode:**
   - Two mobile devices connected to an offline travel router (no internet) connect to local server IP and successfully transfer a 10MB photo via WebRTC DataChannel.
5. **NFC Pairing:**
   - Reading programmed tag triggers browser navigation to `/join/[token]`.
