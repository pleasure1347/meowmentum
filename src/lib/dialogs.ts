import type { MouseEvent } from 'react';

/** True when the pointer is on a dialog's backdrop: outside its box, not just on its padding or scrollbar. */
export function onBackdrop(e: MouseEvent<HTMLDialogElement>): boolean {
  if (e.target !== e.currentTarget) return false;
  const box = e.currentTarget.getBoundingClientRect();
  return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
}

const anyDialogOpen = () => document.querySelector('dialog[open]') !== null;

/**
 * Runs `fn` once no dialog is open: right away, or as soon as the last open
 * one closes. Popups that arrive on their own (a milestone, the sleep form
 * after check-in) use it to wait their turn instead of stacking. Returns a
 * function that cancels the wait.
 */
export function whenNoDialogOpen(fn: () => void): () => void {
  if (!anyDialogOpen()) {
    fn();
    return () => {};
  }
  const observer = new MutationObserver(() => {
    if (anyDialogOpen()) return;
    observer.disconnect();
    fn();
  });
  // A dialog closes by losing `open`, or by leaving the page altogether.
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  return () => observer.disconnect();
}
