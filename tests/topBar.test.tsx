// @vitest-environment happy-dom
/**
 * The action row of the top bar has a budget of nine buttons: with one more
 * the row wraps at 1280 px and the document title loses its line
 * (`scripts/egm-rescue-proof.mjs`). These tests count the same buttons as that
 * proof and hold what the budget may not cost: the privacy controls, the
 * export and the help stay in the row, the print stays one menu away and the
 * keyboard shortcuts one dialog.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportMenu } from '../src/components/ExportMenu';
import { HelpModal } from '../src/components/HelpModal';
import { TopBar, type TopBarProps } from '../src/components/TopBar';
import { IMPORT_ACCEPT, IMPORT_EXTENSIONS } from '../src/core/documentImport';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const topBarProps: TopBarProps = {
  title: 'Quarterly Report',
  onTitleChange: vi.fn(),
  mode: 'write',
  onModeChange: vi.fn(),
  pageSize: 'A4',
  onPageSizeChange: vi.fn(),
  showOutline: true,
  onToggleOutline: vi.fn(),
  showComments: false,
  openCommentCount: 0,
  onToggleComments: vi.fn(),
  onNewDocument: vi.fn(),
  onImportFile: vi.fn(),
  onOpenMerge: vi.fn(),
  onOpenLibrary: vi.fn(),
  onExportDocx: vi.fn(),
  onExportOdt: vi.fn(),
  onExportHtml: vi.fn(),
  onExportMarkdown: vi.fn(),
  onExportPdf: vi.fn(),
  onExportSidecar: vi.fn(),
  onToggleFind: vi.fn(),
  onOpenPageSetup: vi.fn(),
  onOpenHelp: vi.fn(),
  onPrint: vi.fn(),
  keeping: false,
  onToggleKeeping: vi.fn(),
  onOpenClearAll: vi.fn(),
};

/** The markup of a component, parsed so that the selectors of the proof apply. */
const parse = (element: React.ReactElement): Document =>
  new DOMParser().parseFromString(
    renderToStaticMarkup(<I18nProvider>{element}</I18nProvider>),
    'text/html',
  );

const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';

const topBar = () => parse(<TopBar {...topBarProps} />);
const exportMenu = '.ow-export-menu:not(.ow-import-menu)';

// The mounted tests render into a host of their own; the parsed ones never use it.
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // The provider follows the language of the browser: the tests read English.
  localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
});

describe('TopBar action row', () => {
  it('keeps to the budget of nine buttons', () => {
    expect(topBar().querySelectorAll('.ow-topbar-actions .ow-btn').length).toBeLessThanOrEqual(9);
  });

  it('keeps the privacy controls, the export and the help in the row', () => {
    const row = topBar().querySelector('.ow-topbar-actions') as HTMLElement;
    const clear = row.querySelector('.ow-clear-all');
    // The Clear carries its name and stands in no menu: it stays one click away.
    expect(text(clear)).toBe('Clear');
    expect(clear?.closest('[role="menu"]')).toBeNull();
    expect(row.querySelector('.ow-btn-keep')).not.toBeNull();
    expect(row.querySelector('.ow-export-trigger')).not.toBeNull();
    expect(
      row.querySelector('.ow-btn[aria-label="Help, workflow tips and keyboard shortcuts"]'),
    ).not.toBeNull();
  });

  it('keeps the print behind the export button, as the last item of its menu', () => {
    const doc = topBar();
    const print = [...doc.querySelectorAll('[title="Print / Save PDF (Ctrl+P)"]')];
    expect(print).toHaveLength(1);
    expect(print[0].matches(`${exportMenu} [role="menuitem"]`)).toBe(true);
    const items = [...doc.querySelectorAll(`${exportMenu} [role="menuitem"]`)].map(text);
    expect(items).toEqual([
      'Word (.docx)',
      'PDF (.pdf)',
      'OpenDocument (.odt)',
      'Standalone HTML (.html)',
      'Markdown (.md)',
      'Sidecar JSON (.openwrite.json)',
      'Print',
    ]);
  });

  it('answers the help and the keyboard shortcuts with one button', () => {
    const row = topBar().querySelector('.ow-topbar-actions') as HTMLElement;
    const buttons = [...row.querySelectorAll('button')];
    const namingShortcuts = buttons.filter((button) =>
      /shortcut/i.test(`${button.getAttribute('title')} ${button.getAttribute('aria-label')}`),
    );
    // The help button names both: a button of its own for the shortcuts would be
    // a second one, and it is the tenth button of the row.
    expect(namingShortcuts).toHaveLength(1);
    expect(namingShortcuts[0].getAttribute('aria-label')).toBe(
      'Help, workflow tips and keyboard shortcuts',
    );
  });

  it('exposes quick-access undo, redo, and quick print controls', () => {
    const doc = topBar();
    expect(doc.querySelector('button[title="Undo (Ctrl+Z)"]')).not.toBeNull();
    expect(doc.querySelector('button[title="Redo (Ctrl+Y)"]')).not.toBeNull();
    expect(doc.querySelector('button[title="Quick Print (Ctrl+P)"]')).not.toBeNull();
  });

  it('offers in its picker only the file types the importer reads', () => {
    const picker = topBar().querySelector('input[type="file"]');
    expect(picker?.getAttribute('accept')).toBe(IMPORT_ACCEPT);
    // The list is the importer's own: a type added in one place shows up in the other.
    expect(picker?.getAttribute('accept')?.split(',')).toEqual(
      IMPORT_EXTENSIONS.map((extension) => `.${extension}`),
    );
  });
});

describe('HelpModal', () => {
  it('hands the keyboard shortcuts to the button that names them', async () => {
    const onOpenShortcuts = vi.fn();
    await act(() => {
      root.render(
        <I18nProvider>
          <HelpModal onClose={vi.fn()} onRestartTour={vi.fn()} onOpenShortcuts={onOpenShortcuts} commands={[]} />
        </I18nProvider>,
      );
    });
    expect(host.querySelector('#ow-help-title')).not.toBeNull();
    const open = [...host.querySelectorAll('button')].find(
      (button) => text(button) === 'Show all keyboard shortcuts',
    );
    // The shortcuts lost their button in the bar: this one is where they went.
    expect(open).toBeDefined();
    await act(() => {
      open?.click();
    });
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
  });
});

describe('ExportMenu', () => {
  it('runs the chosen command, closes the menu and hands the focus to the button', async () => {
    const onPrint = vi.fn();
    await act(() => {
      root.render(
        <I18nProvider>
          <ExportMenu
            onExportDocx={vi.fn()}
            onExportOdt={vi.fn()}
            onExportHtml={vi.fn()}
            onExportMarkdown={vi.fn()}
            onExportPdf={vi.fn()}
            onExportSidecar={vi.fn()}
            onPrint={onPrint}
          />
        </I18nProvider>,
      );
    });
    const trigger = host.querySelector<HTMLButtonElement>('.ow-export-trigger') as HTMLButtonElement;
    await act(() => {
      trigger.click();
    });
    const print = host.querySelector<HTMLButtonElement>(
      `${exportMenu} [role="menuitem"]:last-child`,
    ) as HTMLButtonElement;
    expect(text(print)).toBe('Print');

    print.focus();
    await act(() => {
      print.click();
    });
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.ow-export-menu')?.hasAttribute('hidden')).toBe(true);
    expect(document.activeElement).toBe(trigger);
  });
});
