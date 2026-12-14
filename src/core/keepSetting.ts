/**
 * The switch that keeps the session in the browser between visits.
 *
 * It is one entry in the local storage of the origin, and it is opt-in:
 * only the entry that says 'on' turns the keeping on. A start that finds
 * no entry — or any other value — keeps nothing, so a browser that was
 * never asked stores no document. Turning the keeping off takes the entry
 * away instead of writing 'off' over it, so nothing of the switch itself
 * outlives the turning off.
 *
 * The entry carries no document content; the content keys live in the
 * session stores, and every one of them refuses to read or write while
 * this switch stands off.
 */
export const KEEP_SETTING_KEY = 'openwrite-keeping';

/** Whether the session is kept in this browser. Off unless the entry says 'on'. */
export function isKeepingOn(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(KEEP_SETTING_KEY) === 'on';
  } catch {
    // Storage can be unavailable (private mode); nothing is kept then.
    return false;
  }
}

/** Turn the keeping on, or take the entry away so nothing of it outlives off. */
export function setKeepingOn(on: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (on) window.localStorage.setItem(KEEP_SETTING_KEY, 'on');
    else window.localStorage.removeItem(KEEP_SETTING_KEY);
  } catch {
    // The switch then holds for this tab only.
  }
}
