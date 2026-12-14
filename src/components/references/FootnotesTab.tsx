import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Check, Pencil, Superscript, Trash2 } from 'lucide-react';
import { type FootnoteKind } from '../../core/footnotes';
import { useI18n } from '../../i18n/context';
import { ensureBodyTextblockSelection } from './bodySelection';

export interface FootnoteListEntry {
  id: string;
  kind: FootnoteKind;
  ordinal: number;
  text: string;
}

interface FootnotesTabProps {
  editor: Editor | null;
  footnoteItems: FootnoteListEntry[];
  onStatusMessage: (message: string) => void;
}

/** The footnotes tab of the references rail: quick add form and note list. */
export const FootnotesTab: React.FC<FootnotesTabProps> = ({
  editor,
  footnoteItems,
  onStatusMessage,
}) => {
  const { t } = useI18n();
  const [newNoteKind, setNewNoteKind] = useState<FootnoteKind>('footnote');
  const [newNoteText, setNewNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const handleJumpFootnote = (id: string) => {
    if (!editor) return;
    let jumpPos: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (jumpPos !== null) return false;
      if (node.type.name === 'footnoteReference' && node.attrs.footnoteId === id) {
        jumpPos = pos + node.nodeSize;
        return false;
      }
      return true;
    });
    const domRef = document.querySelector(`.ow-prose sup[data-footnote-id="${CSS.escape(id)}"]`);
    domRef?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (jumpPos !== null) {
      editor.chain().focus().setTextSelection(jumpPos).scrollIntoView().run();
    }
  };

  const handleAddFootnote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    ensureBodyTextblockSelection(editor);
    const inserted = editor
      .chain()
      .focus()
      .insertFootnote({ kind: newNoteKind, text: newNoteText.trim() })
      .run();
    if (inserted) {
      setNewNoteText('');
      onStatusMessage(t('references.footnoteAdded'));
    }
  };

  const handleSaveFootnoteEdit = (id: string) => {
    if (!editor) return;
    const ok = editor.commands.updateFootnoteText(id, editingNoteText.trim());
    if (ok) {
      setEditingNoteId(null);
      setEditingNoteText('');
      onStatusMessage(t('references.footnoteSaved'));
    }
  };

  const handleRemoveFootnote = (id: string) => {
    if (!editor) return;
    if (editor.commands.removeFootnoteById(id)) {
      if (editingNoteId === id) {
        setEditingNoteId(null);
        setEditingNoteText('');
      }
      onStatusMessage(t('references.footnoteRemoved'));
    }
  };

  return (
          <div className="ow-comments-list ow-references-body">
            <form className="ow-reference-quick-form" onSubmit={handleAddFootnote}>
              <div className="ow-reference-kind-row">
                <button
                  type="button"
                  className={`ow-btn ow-btn-compact ${newNoteKind === 'footnote' ? 'is-active' : ''}`}
                  aria-pressed={newNoteKind === 'footnote'}
                  onClick={() => setNewNoteKind('footnote')}
                >
                  {t('references.kindFootnote')}
                </button>
                <button
                  type="button"
                  className={`ow-btn ow-btn-compact ${newNoteKind === 'endnote' ? 'is-active' : ''}`}
                  aria-pressed={newNoteKind === 'endnote'}
                  onClick={() => setNewNoteKind('endnote')}
                >
                  {t('references.kindEndnote')}
                </button>
              </div>
              <textarea
                className="ow-comment-textarea"
                rows={2}
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder={t('references.newNotePlaceholder')}
                aria-label={t('references.newNotePlaceholder')}
              />
              <button
                type="submit"
                className="ow-btn ow-btn-primary ow-btn-compact ow-reference-full-btn"
                disabled={!editor}
              >
                <Superscript size={13} />
                <span>{t('references.addFootnoteBtn')}</span>
              </button>
            </form>

            {footnoteItems.length === 0 ? (
              <p className="ow-outline-empty">{t('references.footnotesEmpty')}</p>
            ) : (
              footnoteItems.map((item) => {
                const isEditing = editingNoteId === item.id;
                const badgeLabel = item.kind === 'endnote' ? `E${item.ordinal}` : `F${item.ordinal}`;
                return (
                  <article key={item.id} className="ow-comment-card ow-reference-card">
                    <div className="ow-comment-card-head">
                      <button
                        type="button"
                        className="ow-reference-jump-btn"
                        onClick={() => handleJumpFootnote(item.id)}
                        title={t('references.jumpToFootnote')}
                      >
                        <span className="ow-reference-key-badge ow-tabular">{badgeLabel}</span>
                        <span className="ow-reference-kind-label">
                          {item.kind === 'endnote'
                            ? t('references.kindEndnote')
                            : t('references.kindFootnote')}
                        </span>
                      </button>
                      <div className="ow-comment-actions">
                        <button
                          type="button"
                          className="ow-tool-btn"
                          onClick={() => {
                            if (isEditing) {
                              setEditingNoteId(null);
                              setEditingNoteText('');
                            } else {
                              setEditingNoteId(item.id);
                              setEditingNoteText(item.text);
                            }
                          }}
                          title={t('references.editFootnote')}
                          aria-label={t('references.editFootnote')}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="ow-tool-btn ow-btn-danger-subtle"
                          onClick={() => handleRemoveFootnote(item.id)}
                          title={t('references.removeFootnote')}
                          aria-label={t('references.removeFootnote')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="ow-reference-inline-edit">
                        <textarea
                          className="ow-comment-textarea"
                          rows={2}
                          value={editingNoteText}
                          onChange={(e) => setEditingNoteText(e.target.value)}
                          aria-label={t('references.editFootnote')}
                          autoFocus
                        />
                        <div className="ow-comment-composer-actions">
                          <button
                            type="button"
                            className="ow-btn ow-btn-compact"
                            onClick={() => {
                              setEditingNoteId(null);
                              setEditingNoteText('');
                            }}
                          >
                            {t('comments.cancel')}
                          </button>
                          <button
                            type="button"
                            className="ow-btn ow-btn-primary ow-btn-compact"
                            onClick={() => handleSaveFootnoteEdit(item.id)}
                          >
                            <Check size={12} />
                            <span>{t('references.saveFootnote')}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="ow-reference-note-preview"
                        onClick={() => handleJumpFootnote(item.id)}
                        title={t('references.jumpToFootnote')}
                      >
                        {item.text || t('references.emptyNoteText')}
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>
  );
};
