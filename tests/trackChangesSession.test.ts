import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRACK_CHANGES_SESSION,
  normalizeTrackChangesSession,
} from '../src/core/trackChangesSession';

describe('the recording state of a session', () => {
  it('falls back to the default for anything it cannot read', () => {
    expect(normalizeTrackChangesSession(null)).toEqual(DEFAULT_TRACK_CHANGES_SESSION);
    expect(normalizeTrackChangesSession('nonsense')).toEqual(DEFAULT_TRACK_CHANGES_SESSION);
    expect(normalizeTrackChangesSession({ tracking: 'yes' })).toEqual(
      DEFAULT_TRACK_CHANGES_SESSION,
    );
    expect(normalizeTrackChangesSession({ tracking: true, author: 7 })).toEqual({
      tracking: true,
      author: '',
    });
  });

  it('trims the author and keeps the name inside the length limit', () => {
    expect(normalizeTrackChangesSession({ tracking: false, author: '  Ada  ' })).toEqual({
      tracking: false,
      author: 'Ada',
    });
    const longName = 'A'.repeat(120);
    expect(normalizeTrackChangesSession({ tracking: true, author: longName }).author).toHaveLength(
      80,
    );
  });

  it('keeps a stored recording that it can read', () => {
    expect(normalizeTrackChangesSession({ tracking: true, author: 'Ada' })).toEqual({
      tracking: true,
      author: 'Ada',
    });
  });
});
