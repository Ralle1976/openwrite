/**
 * Änderungsverfolgung — the recording state a session keeps.
 *
 * The changes themselves travel with the document; what the session adds is
 * the recording: whether it is switched on and under which name new changes
 * are written. The shape mirrors the proofing state, so the store, the hook
 * and the panel all speak the same small language.
 */

/** The recording state of a session: on/off and the name of the author. */
export interface TrackChangesSession {
  /** True while the recording is switched on. */
  tracking: boolean;
  /** The name new changes carry. Empty when no name was given. */
  author: string;
}

export const DEFAULT_TRACK_CHANGES_SESSION: TrackChangesSession = {
  tracking: false,
  author: '',
};

/** The longest name a session keeps. */
const MAX_AUTHOR_LENGTH = 80;

/** Read a stored state; anything unexpected falls back to the default. */
export function normalizeTrackChangesSession(raw: unknown): TrackChangesSession {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TRACK_CHANGES_SESSION };
  const value = raw as Partial<TrackChangesSession>;
  return {
    tracking: value.tracking === true,
    author:
      typeof value.author === 'string'
        ? value.author.trim().slice(0, MAX_AUTHOR_LENGTH)
        : DEFAULT_TRACK_CHANGES_SESSION.author,
  };
}
