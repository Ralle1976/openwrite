/**
 * Onboarding state for the first-run tour.
 *
 * The flag lives in localStorage only — the app never sends it anywhere and
 * the tour can always be restarted from the help dialog.
 */
export const TOUR_STORAGE_KEY = 'openwrite:tourSeen';

/** Whether the first-run tour has already been shown on this device. */
export function hasSeenTour(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remember that the tour was shown (or dismissed) on this device. */
export function markTourSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
  } catch {
    // Storage can be unavailable (private mode); the tour then shows again.
  }
}

/** Clear the flag so the next render shows the tour again. */
export function resetTour(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOUR_STORAGE_KEY);
  } catch {
    // Ignore: the tour simply shows again on the next visit.
  }
}
