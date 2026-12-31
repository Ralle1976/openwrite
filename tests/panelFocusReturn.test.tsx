// @vitest-environment happy-dom
/**
 * The focus returns to the control that opened a panel when the panel closes
 * (`AT-U29`): the menus of the table bar, the proofing panel and the record
 * navigator of the mail merge. The behaviour lives in effects, which static
 * markup never runs, so these tests mount the components on a DOM. The browser
 * proofs (`scripts/table-style-proof.mjs`, `scripts/proofing-proof.mjs`,
 * `scripts/merge-proof.mjs`) show the same in the real chrome.
 */
import React, { useState } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from '@tiptap/react';
import { CompareDocsModal } from '../src/components/CompareDocsModal';
import { MergeBar } from '../src/components/MergeBar';
import { ProofingPanel } from '../src/components/ProofingPanel';
import { useDismiss } from '../src/components/TableCellStyleMenu';
import { parseMergeSource } from '../src/core/mailMergeSource';
import type { ProofIssue } from '../src/core/proofing/types';
import type { MailMerge } from '../src/hooks/useMailMerge';
import type { ProofingController } from '../src/hooks/useProofing';
import { I18nProvider } from '../src/i18n/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  // The proofing panel lives in the body, outside the host.
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const mount = (element: React.ReactElement) => act(() => root.render(element));

const button = (text: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === text);

const focus = (element: Element | null | undefined) =>
  act(() => {
    (element as HTMLElement | null | undefined)?.focus();
  });

const click = (element: Element | null | undefined) =>
  act(() => {
    (element as HTMLElement | null | undefined)?.click();
  });

const press = (key: string) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

const pointerDownOn = (element: Element) =>
  act(() => {
    element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });

/** A button outside every panel of the test, as a control of the workbench. */
function outsideButton(text: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = text;
  document.body.appendChild(button);
  return button;
}

/** The mail merge session as the navigator reads it. */
function mergeOf(source: MailMerge['source']): MailMerge {
  return {
    source,
    sourceError: null,
    unknownFields: [],
    navigatorOpen: true,
    previewActive: true,
    recordIndex: 0,
    format: 'docx',
    exporting: false,
    projectedDoc: null,
    projectedPageSetup: null,
    setFormat: vi.fn(),
    setPreviewActive: vi.fn(),
    togglePreview: vi.fn(),
    setRecordIndex: vi.fn(),
    loadSource: vi.fn(),
    loadSourceText: vi.fn(() => true),
    loadSampleSource: vi.fn(() => true),
    clearSource: vi.fn(),
    openNavigator: vi.fn(),
    closeNavigator: vi.fn(),
    insertField: vi.fn(),
    exportRecord: vi.fn(),
    exportAllRecords: vi.fn(),
    exportCombinedPdf: vi.fn(),
    exportDocxZip: vi.fn(),
    navigate: vi.fn(),
  };
}

/** The proofing as the panel reads it; what a test leaves out is empty. */
function proofingOf(overrides: Partial<ProofingController> = {}): ProofingController {
  return {
    state: { setting: 'en', ignored: [], dictionary: [] },
    language: 'en',
    issues: [],
    engineStatus: 'ready',
    open: false,
    openPanel: vi.fn(),
    closePanel: vi.fn(),
    setSetting: vi.fn(),
    ignore: vi.fn(),
    resetIgnored: vi.fn(),
    resetAll: vi.fn(),
    addWord: vi.fn(),
    removeWord: vi.fn(),
    importWords: vi.fn(() => 0),
    exportWords: vi.fn(() => ''),
    applyFix: vi.fn(),
    ...overrides,
  };
}

const issue = (
  kind: ProofIssue['kind'],
  text: string,
  replacement: string,
  suggestions?: string[],
): ProofIssue => ({
  kind,
  from: 1,
  to: 1 + text.length,
  text,
  replacement,
  key: text.toLowerCase(),
  suggestions,
});

const mountPanel = (proofing: ProofingController) =>
  mount(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(ProofingPanel, { editor: {} as Editor, proofing }),
    ),
  );

describe('the menus of the table bar', () => {
  /** A menu the way the table bar builds one: a trigger, and a panel that listens while it is open. */
  function Menu() {
    const [open, setOpen] = useState(false);
    const containerRef = useDismiss(open, () => setOpen(false));
    return (
      <div ref={containerRef}>
        <button type="button" onClick={() => setOpen(!open)}>
          Cell shading
        </button>
        {open && (
          <div role="group" aria-label="Cell shading">
            <button type="button">Sand</button>
          </div>
        )}
      </div>
    );
  }

  const panelOf = () => document.querySelector('[role="group"]');

  it('hands the focus back to its trigger on Escape, and listens again once it reopened', async () => {
    await mount(React.createElement(Menu));
    const trigger = button('Cell shading');
    await click(trigger);
    await focus(button('Sand'));
    await press('Escape');
    expect(panelOf()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // While the menu is closed nothing pulls the focus to the trigger.
    const elsewhere = outsideButton('Elsewhere');
    await focus(elsewhere);
    await press('Escape');
    expect(document.activeElement).toBe(elsewhere);

    await click(trigger);
    await focus(button('Sand'));
    await press('Escape');
    expect(panelOf()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on a pointer down outside and returns the focus; one inside leaves it open', async () => {
    await mount(React.createElement(Menu));
    const trigger = button('Cell shading');
    await click(trigger);
    await focus(button('Sand'));

    await pointerDownOn(button('Sand') as Element);
    expect(panelOf()).not.toBeNull();

    await pointerDownOn(outsideButton('Elsewhere'));
    expect(panelOf()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('the proofing panel', () => {
  const opener = () => host.querySelector<HTMLButtonElement>('.ow-proofing-open');

  it('returns the focus to the button that opened it, whichever way it closed', async () => {
    const open = proofingOf({ open: true, issues: [issue('phrase', 'should of', 'should have')] });
    await mountPanel(open);
    await focus(document.querySelector('.ow-proofing-panel select'));

    await press('Escape');
    expect(open.closePanel).toHaveBeenCalledTimes(1);
    await mountPanel(proofingOf({ open: false }));
    expect(document.activeElement).toBe(opener());
  });

  it('a click on its button closes it through the controller, and takes the focus back', async () => {
    const open = proofingOf({ open: true });
    await mountPanel(open);
    await focus(document.querySelector('.ow-proofing-panel select'));

    await click(opener());
    expect(open.closePanel).toHaveBeenCalledTimes(1);
    await mountPanel(proofingOf({ open: false }));
    expect(document.activeElement).toBe(opener());
  });

  it('keeps the focus in the panel after a chip removed the finding that was focused', async () => {
    const misspelling = issue('misspelling', 'langauge', 'language', ['language']);
    const phrase = issue('phrase', 'should of', 'should have');
    await mountPanel(proofingOf({ open: true, issues: [misspelling, phrase] }));
    const chip = [...document.querySelectorAll('.ow-proof-suggestions button')][0];
    await focus(chip);
    await click(chip);
    expect(document.querySelector('.ow-proof-suggestions')).not.toBeNull();

    // The render after the fix lists the finding that now stands in its place.
    await mountPanel(proofingOf({ open: true, issues: [phrase] }));
    const held = document.activeElement;
    expect(held?.closest('.ow-proofing-list li')).not.toBeNull();
    expect(held).toBe(document.querySelector('.ow-proofing-list li button'));

    // With the list empty the language select is where the focus goes.
    const lone = issue('misspelling', 'teh', 'the', ['the']);
    await mountPanel(proofingOf({ open: true, issues: [lone] }));
    const lastChip = [...document.querySelectorAll('.ow-proof-suggestions button')][0];
    await focus(lastChip);
    await click(lastChip);
    await mountPanel(proofingOf({ open: true, issues: [] }));
    expect(document.activeElement).toBe(document.querySelector('.ow-proofing-panel select'));
  });
});

describe('the record navigator of the mail merge', () => {
  const source = parseMergeSource('name,city\nAnna,Berlin\nMax,Hamburg', 'csv');

  const mountBar = (merge: MailMerge) =>
    mount(React.createElement(I18nProvider, null, React.createElement(MergeBar, { merge })));

  /** The suite drops the bar when the navigator closes. */
  const dropBar = () => mount(React.createElement(React.Fragment, null));

  it('returns the focus to the control that had it before, when the focus stood in the bar', async () => {
    const before = outsideButton('Before');
    await focus(before);
    await mountBar(mergeOf(source));
    await focus(document.querySelector('.ow-merge-bar button'));

    await dropBar();
    expect(document.activeElement).toBe(before);
  });

  it('leaves the focus where the writer put it outside the bar', async () => {
    await focus(outsideButton('Before'));
    await mountBar(mergeOf(source));
    const elsewhere = outsideButton('Elsewhere');
    await focus(elsewhere);

    await dropBar();
    expect(document.activeElement).toBe(elsewhere);
  });
});

describe('CompareDocsModal Escape handling (#58)', () => {
  it('closes on Escape both before and after selecting a comparison file', async () => {
    const onClose = vi.fn();
    await mount(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(CompareDocsModal, {
          currentDoc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'One' }] }] },
          onClose,
        }),
      ),
    );

    // Escape before selecting a file
    await press('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);

    // Select a markdown file via the file input and press Escape again
    const input = document.querySelector<HTMLInputElement>('#compare-file-input');
    expect(input).not.toBeNull();
    const file = new File(['# One\n\nTwo\n'], 'compare.md', { type: 'text/markdown' });
    await act(async () => {
      Object.defineProperty(input!, 'files', { value: [file], configurable: true });
      input!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await press('Escape');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
