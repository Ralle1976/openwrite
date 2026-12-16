import { describe, expect, it } from 'vitest';
import { HELP_FEATURES, HELP_QUICK_START } from '../src/core/helpContent.mjs';
import { HELP_WALKTHROUGHS } from '../src/core/helpWalkthroughs.mjs';
import { inlineSpans, isKeys } from '../src/core/helpInline.mjs';

/** Every text of the registry, in both languages. */
const registryTexts = (): string[] => {
  const texts: string[] = [];
  for (const step of HELP_QUICK_START) texts.push(step.de, step.en);
  for (const feature of HELP_FEATURES) {
    for (const text of [feature.de, feature.en]) {
      texts.push(text.title, text.where, text.summary, ...text.steps);
      if (text.tip) texts.push(text.tip);
    }
  }
  for (const walkthrough of HELP_WALKTHROUGHS) {
    texts.push(walkthrough.de.summary, walkthrough.en.summary);
    for (const step of walkthrough.steps) texts.push(step.de, step.en);
  }
  return texts;
};

describe('inlineSpans', () => {
  it('keeps a text without a span as it is', () => {
    expect(inlineSpans('Im Dokument steht Eingefügtes unterstrichen.')).toEqual([
      { kind: 'text', text: 'Im Dokument steht Eingefügtes unterstrichen.' },
    ]);
  });

  it('splits a text into its text and its spans, in order', () => {
    expect(inlineSpans('Über `Neu` die Vorlage öffnen: `Esc` bricht ab.')).toEqual([
      { kind: 'text', text: 'Über ' },
      { kind: 'code', text: 'Neu' },
      { kind: 'text', text: ' die Vorlage öffnen: ' },
      { kind: 'keys', text: 'Esc' },
      { kind: 'text', text: ' bricht ab.' },
    ]);
  });

  it('names keys only where the reader types them', () => {
    for (const span of ['Ctrl + F', 'Ctrl + Shift + E', 'Ctrl+Z', 'Esc', 'Enter', 'F7']) {
      expect(isKeys(span), span).toBe(true);
    }
    // A cell, a language, a button and a label look like keys but are read, not typed.
    for (const span of ['A1', 'DE', 'Neu', '.docx', 'Standard', 'Ctrl + Neu', '']) {
      expect(isKeys(span), span).toBe(false);
    }
  });

  it('pairs every backtick of the registry, so none reaches a page', () => {
    const texts = registryTexts();
    const withSpan = texts.filter((text) => text.includes('`')).length;
    expect(withSpan).toBeGreaterThan(100);
    for (const text of texts) {
      for (const part of inlineSpans(text)) {
        expect(part.text, JSON.stringify(text)).not.toContain('`');
      }
    }
  });
});
