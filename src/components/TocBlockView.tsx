import React, { useMemo, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { ListTree, RefreshCw, Trash2 } from 'lucide-react';
import { findHeadingPositionInDoc } from '../core/metrics';
import { DEFAULT_PAGE_SETUP } from '../core/pageSetup';
import { computeTocEntriesWithPages } from '../core/toc';
import { useI18n } from '../i18n/context';
import type { TipTapNode } from '../types/document';

export const TocBlockView: React.FC<NodeViewProps> = ({
  node,
  selected,
  deleteNode,
  editor,
  extension,
}) => {
  const { t } = useI18n();
  const [refreshTick, setRefreshTick] = useState(0);
  const maxLevel = Math.min(3, Math.max(1, Number(node.attrs.maxLevel ?? 3) || 3));
  const customTitle = String(node.attrs.title ?? '').trim();
  const pageSetup =
    (extension.options as { getPageSetup?: () => typeof DEFAULT_PAGE_SETUP } | undefined)?.getPageSetup?.() ??
    DEFAULT_PAGE_SETUP;

  const entries = useMemo(() => {
    const json = editor.getJSON() as TipTapNode;
    const html = editor.getHTML();
    return computeTocEntriesWithPages(json, pageSetup, { maxLevel, html });
    // Recompute whenever document structure changes or the writer clicks Update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editor.state.doc, maxLevel, pageSetup, refreshTick]);

  const jumpToHeading = (headingIndex: number) => {
    const container = editor.view.dom.closest('.ow-canvas-scroll');
    const headings = container?.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3');
    const target = headings?.[headingIndex];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const pos = findHeadingPositionInDoc(editor.state.doc, headingIndex);
    if (pos !== null) {
      editor.chain().focus().setTextSelection(pos).run();
    }
  };

  return (
    <NodeViewWrapper
      className={`ow-toc-block ow-toc-node${selected ? ' is-selected' : ''}`}
      data-ow-toc=""
      contentEditable={false}
    >
      <div className="ow-toc-header">
        <div className="ow-toc-title-row">
          <ListTree size={14} aria-hidden="true" />
          <span className="ow-toc-heading">{customTitle || t('toc.title')}</span>
        </div>
        {editor.isEditable && (
          <div className="ow-toc-actions">
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              onClick={() => setRefreshTick((n) => n + 1)}
              title={t('toc.refreshTitle')}
            >
              <RefreshCw size={12} />
              <span>{t('toc.refresh')}</span>
            </button>
            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle"
              onClick={deleteNode}
              title={t('toc.removeTitle')}
              aria-label={t('toc.removeTitle')}
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="ow-toc-empty">{t('toc.empty')}</p>
      ) : (
        <ol className="ow-toc-list">
          {entries.map((entry) => (
            <li key={entry.id} className={`ow-toc-item is-level-${entry.level}`}>
              <button
                type="button"
                className="ow-toc-link"
                onClick={() => jumpToHeading(entry.index)}
                title={t('toc.jumpTitle')}
              >
                <span className="ow-toc-label">{entry.text}</span>
                <span className="ow-toc-leader" aria-hidden="true" />
                <span className="ow-toc-page">{entry.pageNumber}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </NodeViewWrapper>
  );
};
