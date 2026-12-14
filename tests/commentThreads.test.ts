import { describe, expect, it } from 'vitest';
import {
  dropOrphanReplies,
  isThreadOpen,
  setThreadResolved,
  threadMembers,
} from '../src/core/commentThreads';
import type { DocumentComment } from '../src/types/document';

const root = (overrides: Partial<DocumentComment> = {}): DocumentComment => ({
  id: 'c1',
  author: 'Ana',
  text: 'Opening note',
  quote: 'first paragraph',
  createdAt: '2026-01-02T09:00:00.000Z',
  resolved: false,
  ...overrides,
});

const reply = (overrides: Partial<DocumentComment> = {}): DocumentComment => ({
  id: 'r1',
  parentId: 'c1',
  author: 'Ben',
  text: 'A reply',
  quote: '',
  createdAt: '2026-01-02T10:00:00.000Z',
  resolved: false,
  ...overrides,
});

describe('dropOrphanReplies', () => {
  it('drops a reply whose parent is gone and keeps the parent itself', () => {
    const comments = [root(), reply({ parentId: 'gone' })];
    const kept = dropOrphanReplies(comments);
    expect(kept.map((c) => c.id)).toEqual(['c1']);
  });

  it('keeps a thread where the parent stands', () => {
    const comments = [root(), reply()];
    expect(dropOrphanReplies(comments)).toHaveLength(2);
  });

  it('keeps a reply chain two deep', () => {
    const comments = [root(), reply(), reply({ id: 'r2', parentId: 'r1' })];
    expect(dropOrphanReplies(comments)).toHaveLength(3);
  });

  it('drops a chain whose head is gone', () => {
    const comments = [reply(), reply({ id: 'r2', parentId: 'r1' })];
    expect(dropOrphanReplies(comments)).toHaveLength(0);
  });
});

describe('threadMembers', () => {
  it('collects the parent with every direct and nested reply', () => {
    const comments = [root(), reply(), reply({ id: 'r2', parentId: 'r1' })];
    const members = threadMembers(comments, 'c1');
    expect(members.has('c1')).toBe(true);
    expect(members.has('r1')).toBe(true);
    expect(members.has('r2')).toBe(true);
  });

  it('stays out of the other threads', () => {
    const comments = [root(), reply(), root({ id: 'c2' }), reply({ id: 'r3', parentId: 'c2' })];
    const members = threadMembers(comments, 'c1');
    expect(members.has('r3')).toBe(false);
  });
});

describe('setThreadResolved', () => {
  it('resolves the parent with every reply as one', () => {
    const comments = [root(), reply()];
    const next = setThreadResolved(comments, 'c1', true);
    expect(next.find((c) => c.id === 'c1')?.resolved).toBe(true);
    expect(next.find((c) => c.id === 'r1')?.resolved).toBe(true);
  });

  it('reopens the thread as one', () => {
    const comments = [root({ resolved: true }), reply({ resolved: true })];
    const next = setThreadResolved(comments, 'c1', false);
    expect(next.find((c) => c.id === 'c1')?.resolved).toBe(false);
    expect(next.find((c) => c.id === 'r1')?.resolved).toBe(false);
  });

  it('leaves other threads alone', () => {
    const comments = [
      root({ resolved: true }),
      reply(),
      root({ id: 'c2', resolved: true }),
    ];
    const next = setThreadResolved(comments, 'c1', false);
    expect(next.find((c) => c.id === 'c2')?.resolved).toBe(true);
  });
});

describe('isThreadOpen', () => {
  it('stands open while any member stands open', () => {
    const comments = [root({ resolved: true }), reply()];
    expect(isThreadOpen(comments, 'c1')).toBe(true);
  });

  it('stands closed when every member is resolved', () => {
    const comments = [root({ resolved: true }), reply({ resolved: true })];
    expect(isThreadOpen(comments, 'c1')).toBe(false);
  });
});
