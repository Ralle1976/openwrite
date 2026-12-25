import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { history, undo, undoDepth } from '@tiptap/pm/history';
import { EditorState, type Transaction } from '@tiptap/pm/state';
import { ExportMenu } from '../src/components/ExportMenu';
import { StatusBar } from '../src/components/StatusBar';
import { TABLE_SHADING_COLORS } from '../src/components/tableStyle/shared';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { applySessionDocument, type HydrationTarget } from '../src/core/sessionHydration';
import { I18nProvider } from '../src/i18n/context';

describe('QA Batch #31-#40 regressions', () => {
  it('#31: table cells establish a positioning context for .selectedCell::after', () => {
    const proseCss = fs.readFileSync(path.resolve('src/styles/prose.css'), 'utf8');
    expect(proseCss).toMatch(/\.ow-prose\.ProseMirror th,\s*\.ow-prose\.ProseMirror td\s*\{[^}]*position:\s*relative;/);
  });

  it('#34: applySessionDocument clears ProseMirror undo history so Ctrl+Z cannot restore deleted content', () => {
    const schema = getSchema([StarterKit]);
    let state = EditorState.create({
      schema,
      doc: schema.nodeFromJSON({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Secret draft' }] }],
      }),
      plugins: [history()],
    });
    const dispatch = (tr: Transaction) => {
      state = state.apply(tr);
    };
    dispatch(state.tr.insertText(' extra', state.doc.content.size - 1));
    expect(undoDepth(state)).toBeGreaterThan(0);

    const target: HydrationTarget = {
      schema,
      get state() {
        return state;
      },
      view: {
        updateState(next) {
          state = next;
        },
      },
    };

    applySessionDocument(target, DEFAULT_DOCUMENT_CONTENT);
    expect(undoDepth(state)).toBe(0);
    expect(undo(state, dispatch)).toBe(false);
    expect(state.doc.textContent).not.toContain('Secret draft');
  });

  it('#35: phone landscape status bar wraps and places .ow-status-note on its own row', () => {
    const phoneCss = fs.readFileSync(path.resolve('src/styles/phone.css'), 'utf8');
    expect(phoneCss).toMatch(/\.ow-statusbar\s*\{[^}]*flex-wrap:\s*wrap;/);
    expect(phoneCss).toMatch(/\.ow-status-note\s*\{[^}]*flex:\s*1 1 100%;/);
    expect(phoneCss).toMatch(/\.ow-status-legal\s*\{[^}]*flex-wrap:\s*wrap;/);
  });

  it('#36: touchTargets.css enforces >= 44px touch targets on phones, tablets, and coarse pointers', () => {
    const touchCss = fs.readFileSync(path.resolve('src/styles/touchTargets.css'), 'utf8');
    expect(touchCss).toContain('@media (max-width: 900px), (pointer: coarse)');
    expect(touchCss).toContain('.ow-table-bar .ow-tool-btn');
    expect(touchCss).toContain('.ow-table-swatch');
    expect(touchCss).toContain('.ow-export-item');
    expect(touchCss).toContain('min-height: 44px');
  });

  it('#37: title input placeholder uses --ow-text-muted with opacity 1 for WCAG AA contrast', () => {
    const topbarCss = fs.readFileSync(path.resolve('src/styles/topbar.css'), 'utf8');
    expect(topbarCss).toMatch(/\.ow-title-input::placeholder\s*\{[^}]*color:\s*var\(--ow-text-muted\);[^}]*opacity:\s*1;/);
  });

  it('#38: StatusBar displays effective fitted zoom percentage when fitScale < 1', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <StatusBar
          metrics={{
            words: 10,
            characters: 50,
            charactersNoSpaces: 42,
            paragraphs: 1,
            readingMinutes: 1,
            estimatedPages: 1,
            sentences: 1,
            speakingMinutes: 1,
            headings: 0,
            tables: 0,
            images: 0,
            footnotes: 0,
            signatures: 0,
            readabilityScore: null,
          }}
          mode="write"
          zoom={100}
          fitScale={0.695}
          onZoomChange={vi.fn()}
          statusMessage=""
        />
      </I18nProvider>,
    );
    expect(html).toContain('70% (Fit)');
  });

  it('#39: shading palette has 13 colours (14 tiles with No fill) matching a 7-column grid', () => {
    expect(TABLE_SHADING_COLORS).toHaveLength(13);
    const panelsCss = fs.readFileSync(path.resolve('src/styles/editorChrome-panels.css'), 'utf8');
    expect(panelsCss).toContain('grid-template-columns: repeat(7, 24px);');
  });

  it('#40: ExportMenu shows descriptive format labels instead of bare extensions', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <ExportMenu
          onExportDocx={vi.fn()}
          onExportOdt={vi.fn()}
          onExportHtml={vi.fn()}
          onExportMarkdown={vi.fn()}
          onExportPdf={vi.fn()}
          onExportSidecar={vi.fn()}
          onPrint={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(html).toContain('Word (.docx)');
    expect(html).toContain('Markdown (.md)');
    expect(html).toContain('Sidecar JSON (.openwrite.json)');
  });
});
