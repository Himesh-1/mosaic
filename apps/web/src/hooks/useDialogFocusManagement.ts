"use client";

import { useEffect } from "react";

const DIALOG_SELECTOR = '[role="dialog"][aria-modal="true"]';
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function isVisible(element: HTMLElement): boolean {
  return (
    !element.closest("[hidden], [aria-hidden='true']") &&
    window.getComputedStyle(element).visibility !== "hidden" &&
    element.getClientRects().length > 0
  );
}

/** Keeps focus inside the active app dialog and returns it to its opener. */
export function useDialogFocusManagement(): void {
  useEffect(() => {
    let activeDialog: HTMLElement | null = null;
    let restoreFocusTo: HTMLElement | null = null;
    let focusFrame = 0;

    const findTopDialog = (): HTMLElement | null => {
      const dialogs = Array.from(
        document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR),
      );
      return dialogs.reverse().find(isVisible) ?? null;
    };

    const focusInside = (dialog: HTMLElement) => {
      const initialTarget = dialog.querySelector<HTMLElement>(
        "[autofocus], [data-autofocus]",
      );
      const firstFocusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).find(isVisible);
      const target =
        initialTarget && isVisible(initialTarget)
          ? initialTarget
          : firstFocusable;

      if (target) {
        target.focus({ preventScroll: true });
      } else {
        if (!dialog.hasAttribute("tabindex"))
          dialog.setAttribute("tabindex", "-1");
        dialog.focus({ preventScroll: true });
      }
    };

    const syncDialog = () => {
      const nextDialog = findTopDialog();
      if (nextDialog === activeDialog) return;

      if (!activeDialog && nextDialog) {
        restoreFocusTo =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      }

      activeDialog = nextDialog;
      window.cancelAnimationFrame(focusFrame);

      if (activeDialog) {
        const dialogToFocus = activeDialog;
        focusFrame = window.requestAnimationFrame(() =>
          focusInside(dialogToFocus),
        );
      } else {
        const focusTarget = restoreFocusTo;
        restoreFocusTo = null;
        if (focusTarget?.isConnected) {
          focusTarget.focus({ preventScroll: true });
        }
      }
    };

    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !activeDialog) return;

      const focusable = Array.from(
        activeDialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(isVisible);

      if (focusable.length === 0) {
        event.preventDefault();
        focusInside(activeDialog);
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;

      if (
        event.shiftKey &&
        (current === first || !activeDialog.contains(current))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (current === last || !activeDialog.contains(current))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    const observer = new MutationObserver(syncDialog);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
    document.addEventListener("keydown", handleTab, true);
    syncDialog();

    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", handleTab, true);
      window.cancelAnimationFrame(focusFrame);
    };
  }, []);
}
