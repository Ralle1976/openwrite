/**
 * Schreibprüfung — the rules, the words they read, the state of a session and
 * the plugin that draws the findings.
 */
import { describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, type Plugin } from '@tiptap/pm/state';
import type { Decoration, DecorationSet } from '@tiptap/pm/view';
import { collectProofIssues, issuesFromRuns, MAX_PROOF_ISSUES } from '../src/core/proofing/check';
import { engineIssues, suggestionChips, type SpellEngine } from '../src/core/proofing/engine';
import { detectLanguage } from '../src/core/proofing/language';
import { PROOF_LEXICONS } from '../src/core/proofing/lexicon';
import {
  DEFAULT_PROOFING_STATE,
  IGNORED_LIMIT,
  normalizeProofingState,
  resolveProofLanguage,
  withIgnoredWord,
} from '../src/core/proofing/state';
import { collectProofRuns } from '../src/core/proofing/words';
import type { ProofIssue, ProofLanguage } from '../src/core/proofing/types';
import {
  applyProofFixToTransaction,
  createProofingPlugin,
  proofIssues,
  proofLanguage,
  proofingPluginKey,
} from '../src/extensions/proofing';
import { createTrackChangesPlugin, trackChangesPluginKey } from '../src/extensions/trackChangesPlugin';
import { pendingChanges } from '../src/extensions/trackChanges';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', toDOM: () => ['p', 0] },
    codeBlock: { group: 'block', content: 'text*', code: true, toDOM: () => ['pre', ['code', 0]] },
    text: { group: 'inline' },
  },
  marks: {
    bold: { toDOM: () => ['strong', 0] },
    code: { toDOM: () => ['code', 0] },
    insertion: {
      attrs: { changeId: { default: '' }, author: { default: '' }, date: { default: '' } },
      toDOM: () => ['ins', 0],
    },
    deletion: {
      attrs: { changeId: { default: '' }, author: { default: '' }, date: { default: '' } },
      toDOM: () => ['del', 0],
    },
  },
});

interface Segment {
  text: string;
  marks?: string[];
}

function textNode(segment: Segment): PMNode {
  const node = testSchema.text(segment.text);
  const marks = (segment.marks ?? []).map((name) => testSchema.marks[name].create());
  return marks.length > 0 ? node.mark(marks) : node;
}

function docOf(paragraphs: (string | Segment[])[]): PMNode {
  const blocks = paragraphs.map((paragraph) => {
    if (typeof paragraph === 'string') {
      return testSchema.node('paragraph', null, paragraph ? [testSchema.text(paragraph)] : []);
    }
    const children = paragraph.filter((s) => s.text.length > 0).map(textNode);
    return testSchema.node('paragraph', null, children);
  });
  return testSchema.node('doc', null, blocks);
}

function stateOf(doc: PMNode, withTracking = false): EditorState {
  const plugins: Plugin[] = [createProofingPlugin()];
  if (withTracking) {
    plugins.push(createTrackChangesPlugin({ state: null } as never));
  }
  return EditorState.create({ doc, plugins });
}

function withProofing(
  state: EditorState,
  next: { setting?: 'auto' | 'en' | 'de' | 'off'; ignored?: string[]; fallback?: ProofLanguage },
): EditorState {
  return state.apply(state.tr.setMeta(proofingPluginKey, next));
}

function issuesOf(doc: PMNode, language: ProofLanguage | null, ignored: string[] = []): ProofIssue[] {
  return collectProofIssues(doc, { language, ignored: new Set(ignored) });
}

function decorationsOf(state: EditorState): Decoration[] {
  const plugin = proofingPluginKey.get(state);
  const decorations = plugin?.props.decorations;
  if (!decorations) return [];
  const set = decorations.call(plugin, state) as DecorationSet | undefined;
  return set ? set.find() : [];
}

/** The text of a document as it will be once the open deletions are accepted. */
function finalText(doc: PMNode): string {
  let text = '';
  doc.descendants((node) => {
    if (!node.isText) return;
    if (node.marks.some((mark) => mark.type.name === 'deletion')) return;
    text += node.text ?? '';
  });
  return text;
}

describe('proofing lexicon', () => {
  it('keeps every entry usable by the rules', () => {
    for (const language of ['en', 'de'] as ProofLanguage[]) {
      const lexicon = PROOF_LEXICONS[language];
      for (const [wrong, right] of lexicon.misspellings) {
        expect(wrong, `${language}:${wrong}`).toBe(wrong.toLowerCase());
        expect(wrong, `${language}:${wrong}`).not.toBe(right.toLowerCase());
        expect(right.length, `${language}:${wrong}`).toBeGreaterThan(0);
      }
      for (const phrase of lexicon.phrases) {
        expect(phrase.wrong.length, `${language}:${phrase.wrong.join(' ')}`).toBeGreaterThanOrEqual(2);
        expect(phrase.wrong.join(' '), `${language}`).not.toBe(phrase.right.toLowerCase());
      }
      expect(lexicon.stopwords.size).toBeGreaterThan(20);
    }
  });
});

describe('language detection', () => {
  it('recognises an English and a German text', () => {
    expect(detectLanguage('The document is written in the editor and it is saved.')).toBe('en');
    expect(detectLanguage('Das Dokument wird im Editor geschrieben und es wird gespeichert.')).toBe('de');
  });

  it('does not decide a text that is too short or too mixed', () => {
    expect(detectLanguage('')).toBeNull();
    expect(detectLanguage('Teh')).toBeNull();
    expect(detectLanguage('und the and ist')).toBeNull();
  });
});

describe('the words the rules read', () => {
  it('reads a word that a mark splits into two text nodes as one word', () => {
    const doc = docOf([[{ text: 're' }, { text: 'cieve', marks: ['bold'] }]]);
    const [run] = collectProofRuns(doc);
    expect(run.tokens.map((token) => token.text)).toEqual(['recieve']);
    expect(doc.textBetween(run.tokens[0].from, run.tokens[0].to)).toBe('recieve');
  });

  it('leaves inline code, a code block and a pending deletion unread', () => {
    const doc = docOf([
      [{ text: 'teh ' }, { text: 'teh', marks: ['code'] }, { text: ' ' }, { text: 'teh', marks: ['deletion'] }],
    ]);
    expect(collectProofRuns(doc).flatMap((run) => run.tokens.map((t) => t.text))).toEqual(['teh']);

    const withBlock = testSchema.node('doc', null, [
      testSchema.node('paragraph', null, [testSchema.text('teh')]),
      testSchema.node('codeBlock', null, [testSchema.text('teh')]),
    ]);
    expect(collectProofRuns(withBlock).flatMap((run) => run.tokens.map((t) => t.text))).toEqual(['teh']);
  });

  it('leaves the words inside a URL and an e-mail address unread', () => {
    const doc = docOf(['See https://teh.example.com/teh and teh@example.com now']);
    const words = collectProofRuns(doc).flatMap((run) => run.tokens.map((t) => t.text));
    expect(words).toEqual(['See', 'and', 'now']);
  });

  it('never lets a rule reach from one paragraph into the next', () => {
    const doc = docOf(['the', 'the']);
    expect(issuesOf(doc, 'en')).toEqual([]);
  });
});

describe('the proofing rules', () => {
  it('reports a word that stands right behind itself and keeps one of them', () => {
    const doc = docOf(['This is the the end']);
    const issues = issuesOf(doc, 'en');
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('repeated');
    expect(issues[0].text).toBe('the the');
    expect(issues[0].replacement).toBe('the');
    expect(doc.textBetween(issues[0].from, issues[0].to)).toBe('the the');
  });

  it('leaves a reduplication that is correct as it is alone', () => {
    expect(issuesOf(docOf(['They had had enough']), 'en')).toEqual([]);
    expect(issuesOf(docOf(['Das ist so so']), 'de')).toEqual([]);
  });

  it('reports a known typo with the correction in the case of the text', () => {
    const issues = issuesOf(docOf(['Teh end and teh end']), 'en');
    expect(issues.map((issue) => issue.replacement)).toEqual(['The', 'the']);
    expect(issues.every((issue) => issue.kind === 'misspelling')).toBe(true);
  });

  it('reports a phrase that is almost always meant differently', () => {
    const issues = issuesOf(docOf(['You should of known']), 'en');
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('phrase');
    expect(issues[0].text).toBe('should of');
    expect(issues[0].replacement).toBe('should have');

    const german = issuesOf(docOf(['Seid dem ist das so']), 'de');
    expect(german.map((issue) => issue.replacement)).toEqual(['Seit dem']);
  });

  it('does not read a hyphen as the space a phrase needs', () => {
    expect(issuesOf(docOf(['should-of']), 'en')).toEqual([]);
  });

  it('leaves an acronym alone', () => {
    expect(issuesOf(docOf(['The TEH project']), 'en')).toEqual([]);
  });

  it('keeps quiet about a word the writer ignored', () => {
    const doc = docOf(['teh and should of and the the']);
    expect(issuesOf(doc, 'en', ['teh', 'should of', 'the'])).toEqual([]);
  });

  it('checks nothing while the proofing is switched off', () => {
    expect(issuesOf(docOf(['teh the the']), null)).toEqual([]);
  });

  it('lists the findings in document order and never more than the cap', () => {
    const doc = docOf(['teh', 'teh', 'teh']);
    const issues = issuesOf(doc, 'en');
    expect(issues.map((issue) => issue.from)).toEqual([...issues.map((i) => i.from)].sort((a, b) => a - b));
    expect(issues.length).toBeLessThanOrEqual(MAX_PROOF_ISSUES);
  });

  it('names no spelling on a finding of its own rules — the chips are the dictionary tier’s alone', () => {
    const issues = issuesOf(
      docOf(['The report says its not ready, you should of known, and teh the the end.']),
      'en',
    );
    // One finding of every curated kind, including the misspelling of the
    // lexicon: none of them carries spellings, so none can render a chip.
    expect(new Set(issues.map((issue) => issue.kind))).toEqual(
      new Set(['confusable', 'phrase', 'misspelling', 'repeated']),
    );
    expect(issues.every((issue) => (issue.suggestions ?? []).length === 0)).toBe(true);
    expect(issues.every((issue) => suggestionChips(issue).length === 0)).toBe(true);
  });

  it('checks nothing in a document that is longer than the engine reads', () => {
    const runs = collectProofRuns(docOf(['teh '.repeat(120_000)]));
    expect(issuesFromRuns(runs, { language: 'en', ignored: new Set() })).toEqual([]);
  });
});

describe('the state of a session', () => {
  it('falls back to the default for anything it cannot read', () => {
    expect(normalizeProofingState(null)).toEqual(DEFAULT_PROOFING_STATE);
    expect(normalizeProofingState('nonsense')).toEqual(DEFAULT_PROOFING_STATE);
    expect(normalizeProofingState({ setting: 'fr', ignored: 'x' })).toEqual(DEFAULT_PROOFING_STATE);
    expect(normalizeProofingState({ setting: 'de', ignored: ['Teh', 'teh', 7, ''] })).toEqual({
      setting: 'de',
      ignored: ['teh'],
      dictionary: [],
    });
  });

  it('keeps the ignored words unique and inside the limit', () => {
    let state = DEFAULT_PROOFING_STATE;
    state = withIgnoredWord(state, 'Teh');
    state = withIgnoredWord(state, 'teh');
    expect(state.ignored).toEqual(['teh']);
    for (let i = 0; i < IGNORED_LIMIT + 20; i += 1) {
      state = withIgnoredWord(state, `word${i}`);
    }
    expect(state.ignored).toHaveLength(IGNORED_LIMIT);
  });

  it('resolves the language of the check', () => {
    expect(resolveProofLanguage('off', 'anything', 'en')).toBeNull();
    expect(resolveProofLanguage('de', 'The document is in English', 'en')).toBe('de');
    expect(resolveProofLanguage('auto', 'The document is written in the editor', 'de')).toBe('en');
    expect(resolveProofLanguage('auto', 'Teh', 'de')).toBe('de');
  });
});

describe('the proofing plugin', () => {
  it('draws one mark per finding and leaves the document untouched', () => {
    const doc = docOf(['teh and the the']);
    let state = stateOf(doc);
    state = withProofing(state, { setting: 'en' });

    expect(proofLanguage(state)).toBe('en');
    const issues = proofIssues(state);
    expect(issues).toHaveLength(2);
    const decorations = decorationsOf(state);
    expect(decorations).toHaveLength(2);
    expect(decorations.map((deco) => deco.from)).toEqual(issues.map((issue) => issue.from));
    expect(state.doc.textBetween(0, state.doc.content.size, ' ')).toBe('teh and the the');
  });

  it('follows the language and the ignored words it is given', () => {
    let state = stateOf(docOf(['viellecht ist das so']));
    state = withProofing(state, { setting: 'en' });
    expect(proofIssues(state)).toEqual([]);
    state = withProofing(state, { setting: 'de' });
    expect(proofIssues(state).map((issue) => issue.replacement)).toEqual(['vielleicht']);
    state = withProofing(state, { ignored: ['viellecht'] });
    expect(proofIssues(state)).toEqual([]);
    state = withProofing(state, { setting: 'off' });
    expect(proofLanguage(state)).toBeNull();
    expect(decorationsOf(state)).toEqual([]);
  });

  it('writes the correction into the document', () => {
    let state = withProofing(stateOf(docOf(['teh end'])), { setting: 'en' });
    const [issue] = proofIssues(state);
    const tr = state.tr;
    expect(applyProofFixToTransaction(state, tr, issue)).toBe(true);
    state = state.apply(tr);
    expect(state.doc.textBetween(0, state.doc.content.size, ' ')).toBe('the end');
  });

  it('records the correction while the changes are tracked', () => {
    let state = stateOf(docOf(['teh end']), true);
    state = state.apply(state.tr.setMeta(trackChangesPluginKey, { tracking: true, author: 'Ada' }));
    state = withProofing(state, { setting: 'en' });

    const [issue] = proofIssues(state);
    const tr = state.tr;
    expect(applyProofFixToTransaction(state, tr, issue)).toBe(true);
    state = state.apply(tr);

    const changes = pendingChanges(testSchema, state.doc);
    expect(changes.map((change) => change.kind).sort()).toEqual(['deletion', 'insertion']);
    expect(changes.every((change) => change.author === 'Ada')).toBe(true);
    // The wrong word stays in the document as a deletion, the correction is an
    // insertion behind it — and the final text is the corrected one.
    expect(changes.find((change) => change.kind === 'deletion')?.text).toBe('teh');
    expect(changes.find((change) => change.kind === 'insertion')?.text).toBe('the');
    expect(finalText(state.doc)).toBe('the end');
  });

  it('records a chosen suggestion like the Replace button while the changes are tracked', () => {
    const doc = docOf(['helo end']);
    let state = stateOf(doc, true);
    state = state.apply(state.tr.setMeta(trackChangesPluginKey, { tracking: true, author: 'Ada' }));
    state = withProofing(state, { setting: 'en' });

    // The dictionary tier names its spellings on a word the lexicon does not
    // know; a chip writes the spelling the writer picked through the same
    // fix path as the Replace button.
    const engine: SpellEngine = {
      correct: () => false,
      suggest: () => ['hello', 'hell', 'help'],
    };
    const [issue] = engineIssues(collectProofRuns(doc), {
      engine,
      leftAlone: new Set(),
      covered: proofIssues(state),
    });
    const chosen = issue!.suggestions![1]!;
    const tr = state.tr;
    expect(applyProofFixToTransaction(state, tr, { ...issue!, replacement: chosen })).toBe(true);
    state = state.apply(tr);

    const changes = pendingChanges(testSchema, state.doc);
    expect(changes.map((change) => change.kind).sort()).toEqual(['deletion', 'insertion']);
    expect(changes.every((change) => change.author === 'Ada')).toBe(true);
    expect(changes.find((change) => change.kind === 'deletion')?.text).toBe('helo');
    expect(changes.find((change) => change.kind === 'insertion')?.text).toBe('hell');
    expect(finalText(state.doc)).toBe('hell end');
  });

  it('refuses a correction without a range or without a text', () => {
    const state = withProofing(stateOf(docOf(['teh'])), { setting: 'en' });
    expect(applyProofFixToTransaction(state, state.tr, { from: 2, to: 2, replacement: 'x' })).toBe(false);
    expect(applyProofFixToTransaction(state, state.tr, { from: 1, to: 4, replacement: '' })).toBe(false);
  });
});
