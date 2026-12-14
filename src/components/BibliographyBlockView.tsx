import React from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { BookOpen, RefreshCw, Trash2 } from 'lucide-react';
import { formatBibliographyEntry } from '../core/sources';
import { useI18n } from '../i18n/context';
import type { DocumentSource } from '../types/document';

export const BibliographyBlockView: React.FC<NodeViewProps> = ({
  node,
  selected,
  deleteNode,
  editor,
  extension,
}) => {
  const { t } = useI18n();
  const options = extension.options as
    | { getSources?: () => DocumentSource[]; onOpenSourcesPanel?: () => void }
    | undefined;
  const sources = options?.getSources?.() ?? [];
  const customTitle = String(node.attrs.title ?? '').trim();

  return (
    <NodeViewWrapper
      className={`ow-bibliography-block ow-bibliography-node${selected ? ' is-selected' : ''}`}
      data-ow-bibliography=""
      contentEditable={false}
    >
      <div className="ow-toc-header">
        <div className="ow-toc-title-row">
          <BookOpen size={14} aria-hidden="true" />
          <span className="ow-toc-heading">{customTitle || t('references.bibliographyTitle')}</span>
        </div>
        {editor.isEditable && (
          <div className="ow-toc-actions">
            {options?.onOpenSourcesPanel && (
              <button
                type="button"
                className="ow-btn ow-btn-compact"
                onClick={() => options.onOpenSourcesPanel?.()}
                title={t('references.manageSources')}
              >
                <RefreshCw size={12} />
                <span>{t('references.manageSources')}</span>
              </button>
            )}
            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle"
              onClick={deleteNode}
              title={t('references.removeBibliography')}
              aria-label={t('references.removeBibliography')}
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>

      {sources.length === 0 ? (
        <p className="ow-toc-empty">{t('references.bibliographyEmpty')}</p>
      ) : (
        <ol className="ow-bibliography-list">
          {sources.map((src) => (
            <li key={src.id} className="ow-bibliography-item">
              <span className="ow-bibliography-entry">{formatBibliographyEntry(src)}</span>
            </li>
          ))}
        </ol>
      )}
    </NodeViewWrapper>
  );
};
