import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SuiteFindBar } from '../src/components/SuiteFindBar';
import { SuiteSideRail } from '../src/components/SuiteSideRail';
import { SuiteTopBar } from '../src/components/SuiteTopBar';

describe('SuiteTopBar (@open-suite/ui chrome)', () => {
  it('renders brand, sidebar toggle with aria-pressed, title input, actions, mode switcher, and trailing actions', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        SuiteTopBar,
        {
          brandMark: 'W',
          brandName: 'OpenWrite',
          title: 'Quarterly Report',
          onTitleChange: vi.fn(),
          showSidebar: true,
          onToggleSidebar: vi.fn(),
          sidebarToggleTitle: 'Toggle Document Outline',
          modes: [
            { id: 'write', label: 'Write' },
            { id: 'preview', label: 'Paged Preview' },
          ],
          activeMode: 'preview',
          onModeChange: vi.fn(),
          modeGroupAriaLabel: 'Editor View Mode',
          trailingActions: React.createElement('button', { type: 'button' }, 'Print'),
        },
        React.createElement('button', { type: 'button' }, 'Export'),
      ),
    );

    expect(html).toContain('ow-topbar');
    expect(html).toContain('OpenWrite');
    expect(html).toContain('value="Quarterly Report"');
    expect(html).toContain('aria-label="Document title"');
    expect(html).toContain('aria-label="Toggle Document Outline"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Editor View Mode"');
    expect(html).toContain('ow-segmented-btn is-active');
    expect(html).toContain('Export');
    expect(html).toContain('Print');
  });

  it('omits sidebar toggle when onToggleSidebar is not provided', () => {
    const html = renderToStaticMarkup(
      React.createElement(SuiteTopBar, {
        brandMark: 'G',
        brandName: 'OpenGrid',
        title: 'Budget',
        onTitleChange: vi.fn(),
      }),
    );

    expect(html).not.toContain('aria-pressed');
    expect(html).toContain('OpenGrid');
    expect(html).toContain('value="Budget"');
  });
});

describe('SuiteFindBar (@open-suite/ui chrome)', () => {
  it('renders match counter, disabled navigation when empty, and active counter when matches exist', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(SuiteFindBar, {
        query: '',
        onQueryChange: vi.fn(),
        matchCase: false,
        onMatchCaseChange: vi.fn(),
        replacement: '',
        onReplacementChange: vi.fn(),
        matchCount: 0,
        activeMatch: 0,
        onNext: vi.fn(),
        onPrev: vi.fn(),
        onReplace: vi.fn(),
        onReplaceAll: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    expect(emptyHtml).toContain('role="dialog"');
    expect(emptyHtml).toContain('aria-live="polite"');
    expect(emptyHtml).toContain('0 / 0');
    expect(emptyHtml).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Previous match"/);
    expect(emptyHtml).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Next match"/);
    expect(emptyHtml).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Replace current match"/);

    const activeHtml = renderToStaticMarkup(
      React.createElement(SuiteFindBar, {
        query: 'suite',
        onQueryChange: vi.fn(),
        matchCase: true,
        onMatchCaseChange: vi.fn(),
        replacement: 'core',
        onReplacementChange: vi.fn(),
        matchCount: 5,
        activeMatch: 2,
        onNext: vi.fn(),
        onPrev: vi.fn(),
        onReplace: vi.fn(),
        onReplaceAll: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    expect(activeHtml).toContain('3 / 5');
    expect(activeHtml).toContain('aria-pressed="true"');
    expect(activeHtml).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Next match"/);
  });

  it('renders exactly one localized Replace, All, and Close button without dead duplicates (#57)', () => {
    const html = renderToStaticMarkup(
      React.createElement(SuiteFindBar, {
        query: 'text',
        onQueryChange: vi.fn(),
        matchCase: false,
        onMatchCaseChange: vi.fn(),
        replacement: 'next',
        onReplacementChange: vi.fn(),
        matchCount: 2,
        activeMatch: 0,
        onNext: vi.fn(),
        onPrev: vi.fn(),
        onReplace: vi.fn(),
        onReplaceAll: vi.fn(),
        onClose: vi.fn(),
        replaceLabel: 'Ersetzen',
        replaceCurrentAriaLabel: 'Aktuellen Treffer ersetzen',
        replaceAllLabel: 'Alle',
        replaceAllAriaLabel: 'Alle Treffer ersetzen',
        closeTitle: 'Schließen (Esc)',
        closeAriaLabel: 'Suchen und Ersetzen schließen',
      }),
    );

    expect(html.match(/aria-label="Aktuellen Treffer ersetzen"/g)).toHaveLength(1);
    expect(html.match(/aria-label="Alle Treffer ersetzen"/g)).toHaveLength(1);
    expect(html.match(/aria-label="Suchen und Ersetzen schließen"/g)).toHaveLength(1);
    expect(html).not.toContain('aria-label="Replace current match"');
    expect(html).not.toContain('aria-label="Replace all matches"');
    expect(html).not.toContain('aria-label="Close find and replace"');
    expect(html).toContain('>Ersetzen</button>');
    expect(html).toContain('>Alle</button>');
  });

  it('supports find-only mode when showReplace is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(SuiteFindBar, {
        query: 'pdf',
        onQueryChange: vi.fn(),
        matchCase: false,
        onMatchCaseChange: vi.fn(),
        matchCount: 2,
        activeMatch: 99,
        onNext: vi.fn(),
        onPrev: vi.fn(),
        onClose: vi.fn(),
        showReplace: false,
      }),
    );

    expect(html).toContain('2 / 2');
    expect(html).not.toContain('aria-label="Replace text"');
    expect(html).not.toContain('aria-label="Replace current match"');
  });
});

describe('SuiteSideRail (@open-suite/ui chrome)', () => {
  it('renders generic navigation items with badges, levels, and aria-current on active item', () => {
    const html = renderToStaticMarkup(
      React.createElement(SuiteSideRail, {
        title: 'Outline',
        ariaLabel: 'Document Outline',
        items: [
          { id: 'h-1', badge: 'H1', label: 'Introduction', level: 1 },
          { id: 'h-2', badge: 'H2', label: 'Architecture', level: 2 },
        ],
        activeId: 'h-2',
        onSelect: vi.fn(),
      }),
    );

    expect(html).toContain('aria-label="Document Outline"');
    expect(html).toContain('<span class="ow-outline-count">2</span>');
    expect(html).toContain('ow-outline-item level-1');
    expect(html).toContain('ow-outline-item level-2 is-active');
    expect(html).toContain('aria-current="location"');
    expect(html).toContain('Introduction');
    expect(html).toContain('Architecture');
  });

  it('renders emptyText when items array is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(SuiteSideRail, {
        title: 'Sheets',
        items: [],
        onSelect: vi.fn(),
        emptyText: 'No worksheets available.',
        showCount: false,
      }),
    );

    expect(html).toContain('No worksheets available.');
    expect(html).not.toContain('ow-outline-count');
  });
});
