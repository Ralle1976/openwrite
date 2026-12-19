// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ClearAllModal } from '../src/components/ClearAllModal';
import { TopBar } from '../src/components/TopBar';
import { I18nProvider } from '../src/i18n/context';

describe('ClearAllModal', () => {
  it('names what is thrown away and offers the two answers', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <ClearAllModal onClose={vi.fn()} onConfirm={vi.fn()} />
      </I18nProvider>,
    );
    expect(html).toContain('ow-clear-all-body');
    expect(html).toContain('Delete everything?');
    expect(html).toContain('Delete everything</button>');
    expect(html).toContain('Keep working');
  });
});

describe('TopBar privacy controls', () => {
  const props = {
    title: 'Quarterly Report',
    onTitleChange: vi.fn(),
    mode: 'write' as const,
    onModeChange: vi.fn(),
    pageSize: 'A4' as const,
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

  it('shows the switch of the keeping with its state and the Clear button', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <TopBar {...props} keeping={true} />
      </I18nProvider>,
    );
    expect(html).toContain('ow-btn-keep is-active');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('ow-clear-all');
    expect(html).toContain('>Clear</span>');
  });

  it('the switch stands off without the opt-in', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <TopBar {...props} keeping={false} />
      </I18nProvider>,
    );
    expect(html).toContain('ow-btn-keep');
    expect(html).not.toContain('ow-btn-keep is-active');
  });
});
