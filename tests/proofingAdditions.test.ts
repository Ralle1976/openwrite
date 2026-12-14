/**
 * Schreibprüfung — the additions of the curated word lists.
 *
 * Every new entry follows the rules of the engine: the wrong word is a token
 * the rules can read, the fix keeps the capital of the text, and the phrases
 * fix the words, never their case.
 */
import { describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from '@tiptap/pm/model';
import { collectProofIssues } from '../src/core/proofing/check';
import type { ProofIssue, ProofLanguage } from '../src/core/proofing/types';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', toDOM: () => ['p', 0] },
    text: { group: 'inline' },
  },
  marks: {},
});

function docOf(paragraphs: string[]): PMNode {
  const blocks = paragraphs.map((paragraph) =>
    testSchema.node('paragraph', null, paragraph ? [testSchema.text(paragraph)] : []),
  );
  return testSchema.node('doc', null, blocks);
}

function issuesOf(doc: PMNode, language: ProofLanguage | null): ProofIssue[] {
  return collectProofIssues(doc, { language, ignored: new Set() });
}

describe('the additions of the word lists', () => {
  it('reports the German joint writings as the words they mean', () => {
    const issues = issuesOf(docOf(['Aufjedenfall wird das garnicht so']), 'de');
    expect(issues.map((issue) => issue.replacement)).toEqual(['Auf jeden Fall', 'gar nicht']);
    expect(issuesOf(docOf(['das passiert ausversehen']), 'de').map((issue) => issue.replacement))
      .toEqual(['aus Versehen']);
  });

  it('reports the German compound slips of the office language', () => {
    const issues = issuesOf(docOf(['Das korregieren wir zumindestens diesmal']), 'de');
    expect(issues.map((issue) => issue.replacement)).toEqual(['korrigieren', 'zumindest']);
    expect(issuesOf(docOf(['Vieleicht klappt es']), 'de').map((issue) => issue.replacement))
      .toEqual(['Vielleicht']);
  });

  it('reports the German phrase whose doubled letter only the slip carries', () => {
    expect(issuesOf(docOf(['Im vorraus sagte er es']), 'de').map((issue) => issue.replacement))
      .toEqual(['Im Voraus']);
    expect(issuesOf(docOf(['Sie widersprachen ihm']), 'de')).toEqual([]);
  });

  it('reports the English slips of the business register', () => {
    const issues = issuesOf(docOf(['The similiar reciept was recieved']), 'en');
    expect(issues.map((issue) => issue.replacement)).toEqual(['similar', 'receipt', 'received']);
    expect(issuesOf(docOf(['The wreckless driver']), 'en').map((issue) => issue.replacement))
      .toEqual(['reckless']);
  });

  it('reports the English phrase the meant-differently list grew by', () => {
    const issues = issuesOf(docOf(['The case and point was clear']), 'en');
    expect(issues.map((issue) => issue.text)).toEqual(['case and point']);
    expect(issues[0].replacement).toBe('case in point');
    expect(issuesOf(docOf(['Your the first per say']), 'en').map((issue) => issue.replacement))
      .toEqual(["You're the", 'per se']);
  });

  it('writes the correction of an English contraction', () => {
    expect(issuesOf(docOf(['They cant say youre wrong']), 'en').map((issue) => issue.replacement))
      .toEqual(["can't", "you're"]);
  });

  it('leaves the correct neighbours of the additions alone', () => {
    expect(issuesOf(docOf(['seit Jahren und im Voraus und vorausgesetzt und widersprochen']), 'de'))
      .toEqual([]);
    expect(issuesOf(docOf(['per se and deep-seated and regardless']), 'en')).toEqual([]);
  });

  it('does not report a phrase whose fix would only change the case', () => {
    expect(issuesOf(docOf(['das ist im Prinzip dasselbe']), 'de')).toEqual([]);
    expect(issuesOf(docOf(['das ist im prinzip dasselbe']), 'de')).toEqual([]);
  });

  it('leaves a reduplication of the addition alone', () => {
    expect(issuesOf(docOf(['blah blah and bye bye and night night']), 'en')).toEqual([]);
  });
});
