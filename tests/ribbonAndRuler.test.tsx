// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HorizontalRuler } from '../src/components/HorizontalRuler';
import { Ribbon, type RibbonProps } from '../src/components/Ribbon';
import { StatusBar } from '../src/components/StatusBar';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { ProofingController } from '../src/hooks/useProofing';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createMockEditor() {
  const chain = () => {
    const api = {
      focus: () => api,
      undo: () => api,
      redo: () => api,
      setParagraph: () => api,
      toggleHeading: () => api,
      toggleBold: () => api,
      toggleItalic: () => api,
      toggleUnderline: () => api,
      toggleStrike: () => api,
      toggleCode: () => api,
      toggleBulletList: () => api,
      toggleOrderedList: () => api,
      toggleTaskList: () => api,
      toggleBlockquote: () => api,
      toggleCodeBlock: () => api,
      setHorizontalRule: () => api,
      setPageBreak: () => api,
      insertFootnote: () => api,
      insertTable: () => api,
      deleteSelection: () => api,
      insertContent: () => api,
      updateAttributes: () => api,
      command: () => api,
      run: () => true,
    };
    return api;
  };

  const schema = {
    marks: {
      textStyle: { name: 'textStyle' },
      code: { name: 'code' },
      insertion: null,
      deletion: null,
    },
  };

  return {
    schema,
    state: {
      doc: { textBetween: () => '', descendants: () => {} },
      selection: {
        empty: true,
        from: 1,
        to: 1,
        $from: {
          parent: {
            type: { name: 'paragraph' },
            isTextblock: true,
            attrs: {},
          },
          marks: () => [],
        },
      },
      storedMarks: null,
      schema,
    },
    isActive: () => false,
    can: () => ({ undo: () => false, redo: () => false }),
    chain,
    commands: {
      focus: () => true,
      acceptAllChanges: () => true,
      rejectAllChanges: () => true,
    },
    on: () => {},
    off: () => {},
  } as unknown as NonNullable<RibbonProps['editor']>;
}

const mockProofing: ProofingController = {
  state: { setting: 'auto', ignored: [], dictionary: [] },
  language: 'en',
  issues: [],
  open: false,
  engineStatus: 'ready',
  openPanel: vi.fn(),
  closePanel: vi.fn(),
  setSetting: vi.fn(),
  ignore: vi.fn(),
  resetIgnored: vi.fn(),
  resetAll: vi.fn(),
  applyFix: vi.fn(),
  addWord: vi.fn(),
  removeWord: vi.fn(),
  importWords: vi.fn(() => 0),
  exportWords: vi.fn(() => ''),
};

function makeRibbonProps(overrides: Partial<RibbonProps> = {}): RibbonProps {
  return {
    editor: createMockEditor(),
    disabled: false,
    mode: 'write',
    onModeChange: vi.fn(),
    activeTab: 'home',
    onTabChange: vi.fn(),
    collapsed: false,
    onToggleCollapse: vi.fn(),
    onToggleFind: vi.fn(),
    onInvalidLink: vi.fn(),
    onNewDocument: vi.fn(),
    onOpenMerge: vi.fn(),
    onOpenLibrary: vi.fn(),
    onOpenPageSetup: vi.fn(),
    onEditHeader: vi.fn(),
    onEditFooter: vi.fn(),
    pageSetup: DEFAULT_PAGE_SETUP,
    onPageSetupChange: vi.fn(),
    proofing: mockProofing,
    canAddComment: false,
    onAddComment: vi.fn(),
    showComments: true,
    openCommentCount: 0,
    onToggleComments: vi.fn(),
    showOutline: true,
    onToggleOutline: vi.fn(),
    showRuler: true,
    onToggleRuler: vi.fn(),
    zoom: 100,
    onZoomChange: vi.fn(),
    trackingChanges: false,
    onTrackingChangesChange: vi.fn(),
    author: '',
    onAuthorChange: vi.fn(),
    docSnapshot: { type: 'doc', content: [] },
    bandChanges: [],
    onResolveBandChange: vi.fn(),
    onResolveAllBandChanges: vi.fn(),
    onStatusMessage: vi.fn(),
    ...overrides,
  };
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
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

describe('HorizontalRuler', () => {
  it('renders left/right margin zones and single-sequence centimeter tick labels without left-margin duplicates', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <HorizontalRuler widthMm={210} leftMarginMm={20} rightMarginMm={20} renderedWidthPx={794} />
      </I18nProvider>,
    );
    expect(html).toContain('ow-ruler');
    expect(html).toContain('ow-ruler-margin is-left');
    expect(html).toContain('ow-ruler-margin is-right');
    expect(html).toContain('cm');
    expect(html).toContain('width:794px');
    const labels = [...html.matchAll(/class="ow-ruler-num">([^<]+)</g)].map((m) => m[1]);
    expect(labels[0]).toBe('1');
    expect(labels.filter((l) => l === '1')).toHaveLength(1);
    expect(labels).not.toContain('17');
    expect(labels).not.toContain('18');
  });

  it('opens Page Setup on double-click', async () => {
    const onOpenPageSetup = vi.fn();
    await act(() => {
      root.render(
        <I18nProvider>
          <HorizontalRuler
            widthMm={210}
            leftMarginMm={20}
            rightMarginMm={20}
            onOpenPageSetup={onOpenPageSetup}
          />
        </I18nProvider>,
      );
    });
    const wrap = host.querySelector('.ow-ruler-wrap') as HTMLElement;
    await act(() => {
      wrap.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(onOpenPageSetup).toHaveBeenCalledTimes(1);
  });
});

describe('Tabbed Ribbon', () => {
  it('renders all five tabs in EN and switches group contents per tab', () => {
    const homeHtml = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'home' })} />
      </I18nProvider>,
    );
    for (const label of ['Home', 'Insert', 'Layout', 'Review', 'View']) {
      expect(homeHtml).toContain(`>${label}</button>`);
    }
    for (const group of ['Clipboard', 'Font', 'Paragraph', 'Styles', 'Editing']) {
      expect(homeHtml).toContain(`>${group}</span>`);
    }

    const insertHtml = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'insert' })} />
      </I18nProvider>,
    );
    for (const group of ['Pages', 'Tables', 'Media &amp; Links', 'Header &amp; Footer', 'Mail Merge']) {
      expect(insertHtml).toContain(`>${group}</span>`);
    }

    const layoutHtml = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'layout' })} />
      </I18nProvider>,
    );
    for (const group of ['Page Setup', 'Margins &amp; Size']) {
      expect(layoutHtml).toContain(`>${group}</span>`);
    }

    const reviewHtml = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'review' })} />
      </I18nProvider>,
    );
    for (const group of ['Proofing', 'Comments', 'Track Changes']) {
      expect(reviewHtml).toContain(`>${group}</span>`);
    }

    const viewHtml = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'view' })} />
      </I18nProvider>,
    );
    for (const group of ['Views', 'Panels', 'Zoom']) {
      expect(viewHtml).toContain(`>${group}</span>`);
    }
  });

  it('renders German ribbon labels when locale is de', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de');
    const html = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ activeTab: 'home' })} />
      </I18nProvider>,
    );
    for (const label of ['Start', 'Einfügen', 'Layout', 'Überprüfen', 'Ansicht']) {
      expect(html).toContain(`>${label}</button>`);
    }
    expect(html).toContain('>Zwischenablage</span>');
  });

  it('disables every button inside .ow-toolbar when disabled is true', async () => {
    await act(() => {
      root.render(
        <I18nProvider>
          <Ribbon {...makeRibbonProps({ disabled: true })} />
        </I18nProvider>,
      );
    });
    const enabledButtons = [...host.querySelectorAll('.ow-toolbar button')].filter(
      (btn) => !(btn as HTMLButtonElement).disabled,
    );
    expect(enabledButtons).toHaveLength(0);
  });

  it('hides the ribbon body when collapsed', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <Ribbon {...makeRibbonProps({ collapsed: true })} />
      </I18nProvider>,
    );
    expect(html).toContain('ow-ribbon-tabs');
    expect(html).not.toContain('id="ow-ribbon-panel"');
  });
});

describe('Word-style StatusBar', () => {
  it('renders Page X of Y, proofing indicator, mode status, and zoom controls without duplicating TopBar switcher', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <StatusBar
          metrics={{
            words: 120,
            characters: 740,
            charactersNoSpaces: 620,
            paragraphs: 4,
            readingMinutes: 1,
            estimatedPages: 2,
          }}
          totalPages={3}
          mode="write"
          proofingIssuesCount={2}
          proofingLanguage="en"
          onOpenProofing={vi.fn()}
          zoom={100}
          onZoomChange={vi.fn()}
          statusMessage="Saved locally"
        />
      </I18nProvider>,
    );
    expect(html).toContain('Page 1 of 3');
    expect(html).toContain('120 words');
    expect(html).toContain('Proofing: 2 (EN)');
    expect(html).toContain('Mode: Write');
    expect(html).not.toContain('ow-status-view-switch');
    expect(html).toContain('ow-status-zoom-group');
  });
});
