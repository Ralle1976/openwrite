/**
 * Änderungsverfolgung — the recording state of the session.
 *
 * The hook owns the persisted state (whether the changes are recorded and
 * under which name new changes are written) and keeps the session store in
 * step. The shape mirrors `useProofing`, so the recording survives a reload
 * exactly the way the proofing language does.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TRACK_CHANGES_SESSION,
  normalizeTrackChangesSession,
  type TrackChangesSession,
} from '../core/trackChangesSession';
import { TRACK_CHANGES_KEY } from '../core/sessionKeys';
import { createLocalSessionStore } from '../core/sessionStore';

export interface TrackChangesController {
  /** True while the changes are recorded. */
  tracking: boolean;
  setTracking: (tracking: boolean) => void;
  /** The name new changes carry. */
  author: string;
  setAuthor: (author: string) => void;
}
export function useTrackChangesSession(keeping: boolean): TrackChangesController {
  const store = useMemo(
    () =>
      createLocalSessionStore<TrackChangesSession>({
        key: TRACK_CHANGES_KEY,
        fallback: DEFAULT_TRACK_CHANGES_SESSION,
        normalize: normalizeTrackChangesSession,
      }),
    [],
  );

  const [state, setState] = useState<TrackChangesSession>(() =>
    normalizeTrackChangesSession(store.readSync()),
  );

  // Nothing is written before the stored state has been read, or the default
  // would overwrite the stored recording.
  const loadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void store.load().then((result) => {
      if (cancelled) return;
      setState(normalizeTrackChangesSession(result.value));
      loadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  // `keeping` re-runs this effect when the switch is thrown: turning the
  // keeping on writes the recording of the moment at once.
  useEffect(() => {
    if (!loadedRef.current) return;
    void store.save(state);
  }, [state, store, keeping]);

  const setTracking = useCallback((tracking: boolean) => {
    setState((current) => (current.tracking === tracking ? current : { ...current, tracking }));
  }, []);

  const setAuthor = useCallback((author: string) => {
    setState((current) => (current.author === author ? current : { ...current, author }));
  }, []);

  return { tracking: state.tracking, setTracking, author: state.author, setAuthor };
}
