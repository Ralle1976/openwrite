import React from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/context';

/**
 * The visible page break in the document: a dashed rule with its name, so the
 * writer can tell it apart from a divider. The label follows the interface
 * language; the exported HTML carries no text, only the marker attributes.
 */
export const PageBreakView: React.FC<NodeViewProps> = ({ selected, deleteNode, editor }) => {
  const { t } = useI18n();

  return (
    <NodeViewWrapper
      className={`ow-page-break${selected ? ' is-selected' : ''}`}
      data-page-break="true"
      role="separator"
      aria-label={t('editor.pageBreakLabel')}
    >
      <span className="ow-page-break-label" aria-hidden="true">
        {t('editor.pageBreakLabel')}
      </span>
      {selected && editor.isEditable && (
        <button
          type="button"
          className="ow-page-break-remove ow-tool-btn ow-btn-danger-subtle"
          onClick={deleteNode}
          title={t('editor.pageBreakRemove')}
        >
          <Trash2 size={12} />
        </button>
      )}
    </NodeViewWrapper>
  );
};
