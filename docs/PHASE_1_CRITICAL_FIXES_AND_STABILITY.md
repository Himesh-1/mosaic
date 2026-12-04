# Phase 1: Critical Usability, Data Safety & Reliability

**Status:** Ready for Execution  
**Document Owner:** Senior PM & UI Specialist  
**Target Milestone:** P0 Stability & Usability  
**Target Completion:** Sprint 1  

---

## 1. Executive Summary

Phase 1 addresses critical usability friction, data integrity issues, and dead-ends in Mosaic's existing application. Before expanding the UI or adding new features, the baseline application must be robust, safe against accidental data loss, and free of blocking UX flaws.

---

## 2. Detailed Task Breakdown & Specifications

### Task 1.1: Desktop Chat Keyboard Submission (<kbd>Enter</kbd> to Send)
- **Problem:** Currently in `apps/web/src/components/ChatComposer.tsx`, pressing <kbd>Enter</kbd> on a desktop keyboard inserts a newline instead of sending the message. Users must manually click the "Send" button with the mouse, breaking conversational flow.
- **Specification:**
  - On desktop viewports, pressing <kbd>Enter</kbd> (without modifier keys) triggers message submission.
  - Pressing <kbd>Shift</kbd> + <kbd>Enter</kbd> inserts a newline character in the multiline textarea.
  - On mobile / touch virtual keyboards, preserve default virtual keyboard behavior (Enter creates a newline so users can review before tapping Send).
  - Prevent submission when the input is empty or whitespace-only.
  - Automatically reset textarea height after sending.
- **Files Affected:**
  - `apps/web/src/components/ChatComposer.tsx`

---

### Task 1.2: Replace Native `window.alert()` and `window.confirm()` with Accessible UI
- **Problem:** There are over 50 instances across the web application using native browser `alert()` and `confirm()` dialogs. These block the browser thread, look amateurish, fail on certain mobile browsers/webviews, and violate accessibility guidelines.
- **Specification:**
  - Implement a lightweight, accessible Toast Notification system (`<ToastRegion>` and `useToast` hook) for ephemeral info, success, and error feedback.
  - Implement a modal `<ConfirmDialog>` component for destructive confirmations with proper focus trapping (`aria-modal="true"`, <kbd>Escape</kbd> to dismiss, accessible button labels).
  - Replace all blocking `alert(...)` and `confirm(...)` calls across Space, Settings, Transfer, Poll, and Member components.
- **Files Affected:**
  - `apps/web/src/components/ui/Toast.tsx` *(new)*
  - `apps/web/src/components/ui/ConfirmDialog.tsx` *(new)*
  - `apps/web/src/context/ToastContext.tsx` *(new)*
  - `apps/web/src/components/MemberCard.tsx`
  - `apps/web/src/components/AutoDestructModal.tsx`
  - `apps/web/src/components/TransferList.tsx`
  - Multiple modal and form components.

---

### Task 1.3: Fix 404 Dead-End in `AutoDestructModal.tsx`
- **Problem:** In `apps/web/src/components/AutoDestructModal.tsx`, triggering space destruction or cancellation navigates the user to `/spaces`, which does not exist in the Next.js app router and results in a 404 Not Found error.
- **Specification:**
  - Update navigation redirect to the valid application root: `router.push("/")`.
  - Display an informative toast notifying the user that the space was safely dissolved.
  - Purge IndexedDB local drafts and cached assets for the destroyed space.
- **Files Affected:**
  - `apps/web/src/components/AutoDestructModal.tsx`

---

### Task 1.4: Destructive Action Safeguards (Member Removal & Space Deletion)
- **Problem:** Clicking "Remove Member" in `apps/web/src/components/MemberCard.tsx` immediately fires an API mutation with zero confirmation, leading to accidental removals.
- **Specification:**
  - Hook into `<ConfirmDialog>` before executing member removal or role demotion.
  - Require explicit confirmation dialog: *"Are you sure you want to remove [User] from this Space? They will lose access to all shared media and chat."*
  - Destructive button styled with semantic danger styling (`bg-rose-600 text-white hover:bg-rose-700`).
- **Files Affected:**
  - `apps/web/src/components/MemberCard.tsx`
  - `apps/web/src/components/SpaceSettingsModal.tsx`

---

### Task 1.5: Persist Door Check-In State to Backend Storage
- **Problem:** `apps/web/src/components/DoorCheckInModal.tsx` currently maintains attendee check-in status solely in React local state (`useState`). Refreshing the browser or switching devices wipes all check-in data.
- **Specification:**
  - Connect check-in actions to backend mutations with idempotent tracking (`X-Client-Mutation-Id`).
  - Persist ticket/member check-in timestamps in PostgreSQL (`checked_in_at`, `checked_in_by`).
  - Broadcast check-in events over WebSocket so all hosts and gatekeepers see real-time attendee arrivals.
  - Cache check-in status in local IndexedDB for offline gate scanning resilience.
- **Files Affected:**
  - `apps/api/src/routers/ticketing.py`
  - `apps/web/src/components/DoorCheckInModal.tsx`
  - `apps/web/src/hooks/useTicketing.ts`

---

### Task 1.6: Fix Video Playback in `MediaLightbox.tsx`
- **Problem:** `apps/web/src/components/MediaLightbox.tsx` renders all media items inside an `<img>` tag. When a video file is clicked in the media gallery, it displays as a broken image icon.
- **Specification:**
  - Inspect asset MIME type (`asset.content_type`).
  - If `content_type.startsWith("video/")`, render `<video controls playsInline autoPlay className="max-h-[85vh] max-w-[90vw] rounded-lg" src={assetUrl} />`.
  - Provide fallback download button if playback fails.
  - If `content_type.startsWith("image/")`, render zoomable `<img>`.
- **Files Affected:**
  - `apps/web/src/components/MediaLightbox.tsx`

---

### Task 1.7: Sticky Action Bar in `CreateSpaceModal.tsx` on Mobile Viewports
- **Problem:** On mobile screens (320px–390px), the "Create Space" form contains multiple fields, pushing the primary "Create Space" button below the viewport fold with no visual scroll cue.
- **Specification:**
  - Wrap modal footer in a sticky bottom container (`sticky bottom-0 bg-stone-900/90 backdrop-blur border-t border-stone-800 p-4`).
  - Ensure the submit button remains fixed, visible, and tappable at all times regardless of scroll position.
- **Files Affected:**
  - `apps/web/src/components/CreateSpaceModal.tsx`

---

### Task 1.8: Realtime Domain Cache Invalidation on WebSocket Catch-Up
- **Problem:** In `apps/web/src/hooks/useSpaceRealtime.ts`, when a client reconnects after network disconnection and catches up on missed `ActivityEvent` sequences, domain query caches (such as polls, checklists, and members) do not always invalidate, causing the UI to show stale state.
- **Specification:**
  - On sequence catch-up completion, dispatch cache invalidation triggers across domain hooks (`usePolls`, `useChecklists`, `useMembers`, `useMedia`).
  - Ensure deduplication prevents redundant re-fetches for already-reconciled items.
- **Files Affected:**
  - `apps/web/src/hooks/useSpaceRealtime.ts`

---

## 3. Verification & Acceptance Criteria

1. **Typecheck & Lint:**
   - `npm run typecheck` passes with **0 errors**.
   - `npm run lint` passes with **0 warnings/errors**.
2. **Backend Integrity:**
   - Pytest suite passes 100% (`python -m pytest apps/api/tests`).
3. **End-to-End Verification:**
   - Playwright test verifying desktop <kbd>Enter</kbd> sends chat, while <kbd>Shift</kbd>+<kbd>Enter</kbd> adds newline.
   - Playwright test verifying video displays `<video controls>` in Lightbox.
   - Playwright test verifying `AutoDestructModal` safely redirects to `/`.
   - Playwright test verifying confirm dialog blocks accidental member kicks.
