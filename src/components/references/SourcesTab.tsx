import React, { useMemo, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { BookOpen, ExternalLink, Pencil, Plus, Quote, Trash2 } from 'lucide-react';
import {
  countCitationsInDoc,
  createBlankSource,
  deduplicateCitationKey,
  docHasBibliographyNode,
  normalizeSourceUrl,
} from '../../core/sources';
import { useI18n } from '../../i18n/context';
import type { DocumentSource, TipTapNode } from '../../types/document';
import { ensureBodyTextblockSelection } from './bodySelection';
import { EMPTY_FORM, SourceForm, type SourceFormState } from './SourceForm';

interface SourcesTabProps {
  editor: Editor | null;
  docSnapshot: TipTapNode;
  sources: DocumentSource[];
  onSourcesChange: React.Dispatch<React.SetStateAction<DocumentSource[]>>;
  onStatusMessage: (message: string) => void;
}

/** The sources tab of the references rail: form, list and bibliography toggle. */
export const SourcesTab: React.FC<SourcesTabProps> = ({
  editor,
  docSnapshot,
  sources,
  onSourcesChange,
  onStatusMessage,
}) => {
  const { t, tWith } = useI18n();
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<SourceFormState>(EMPTY_FORM);

  const citationCounts = useMemo(() => countCitationsInDoc(docSnapshot), [docSnapshot]);
  const hasBibBlock = useMemo(() => docHasBibliographyNode(docSnapshot), [docSnapshot]);

  const syncInlineCitations = (updated: DocumentSource) => {
    if (!editor) return;
    const { state } = editor;
    const targets: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
    state.doc.descendants((node, pos) => {
      if (node.type.name === 'citation' && node.attrs.sourceId === updated.id) {
        targets.push({
          pos,
          attrs: {
            ...node.attrs,
            citationKey: updated.citationKey,
            label: updated.title || updated.citationKey,
          },
        });
      }
      return true;
    });
    if (targets.length === 0) return;
    const tr = state.tr;
    for (const target of targets) {
      tr.setNodeMarkup(target.pos, undefined, target.attrs);
    }
    editor.view.dispatch(tr);
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() && !form.author.trim() && !form.citationKey.trim()) return;
    if (form.editingId) {
      const current = sources.find((s) => s.id === form.editingId);
      if (!current) return;
      const citationKey = deduplicateCitationKey(
        form.citationKey.trim() || current.citationKey,
        sources,
        current.id,
      );
      const updated: DocumentSource = {
        id: current.id,
        citationKey,
        author: form.author.trim(),
        title: form.title.trim(),
        year: form.year.trim(),
        publisher: form.publisher.trim(),
        url: normalizeSourceUrl(form.url),
      };
      onSourcesChange((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      syncInlineCitations(updated);
      onStatusMessage(t('references.sourceSaved'));
    } else {
      const created = createBlankSource(sources, {
        citationKey: form.citationKey,
        author: form.author,
        title: form.title,
        year: form.year,
        publisher: form.publisher,
        url: form.url,
      });
      onSourcesChange((prev) => [...prev, created]);
      onStatusMessage(t('references.sourceSaved'));
    }
    setForm(EMPTY_FORM);
    setFormOpen(false);
  };

  const handleEditSource = (src: DocumentSource) => {
    setForm({
      editingId: src.id,
      citationKey: src.citationKey,
      author: src.author,
      title: src.title,
      year: src.year,
      publisher: src.publisher,
      url: src.url,
    });
    setFormOpen(true);
  };

  const handleDeleteSource = (id: string) => {
    onSourcesChange((prev) => prev.filter((item) => item.id !== id));
    if (form.editingId === id) {
      setForm(EMPTY_FORM);
      setFormOpen(false);
    }
    onStatusMessage(t('references.sourceRemoved'));
  };

  const handleCiteSource = (src: DocumentSource) => {
    if (!editor) return;
    ensureBodyTextblockSelection(editor);
    editor
      .chain()
      .focus()
      .insertCitation({
        sourceId: src.id,
        citationKey: src.citationKey,
        label: src.title || src.citationKey,
      })
      .run();
    onStatusMessage(tWith('references.citedStatus', { key: src.citationKey }));
  };

  const handleInsertOrFocusBibliography = () => {
    if (!editor) return;
    if (hasBibBlock) {
      const domBib = document.querySelector('.ow-prose [data-ow-bibliography]');
      domBib?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    let insertPos = editor.state.doc.content.size;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'footnotesList') {
        insertPos = pos;
        return false;
      }
      return true;
    });
    editor.chain().focus().insertContentAt(insertPos, { type: 'bibliography', attrs: { title: '' } }).run();
    onStatusMessage(t('references.bibliographyInserted'));
  };

  return (
    <div className="ow-comments-list ow-references-body">
            <div className="ow-reference-sources-toolbar">
              <button
                type="button"
                className="ow-btn ow-btn-compact"
                onClick={() => {
                  if (formOpen && !form.editingId) {
                    setFormOpen(false);
                    setForm(EMPTY_FORM);
                  } else {
                    setForm(EMPTY_FORM);
                    setFormOpen(true);
                  }
                }}
              >
                <Plus size={13} />
                <span>{t('references.addSourceBtn')}</span>
              </button>
              <button
                type="button"
                className={`ow-btn ow-btn-compact ${hasBibBlock ? 'is-active' : 'ow-btn-primary'}`}
                disabled={!editor}
                onClick={handleInsertOrFocusBibliography}
                title={t('references.insertBibliographyTitle')}
              >
                <BookOpen size={13} />
                <span>
                  {hasBibBlock ? t('references.jumpBibliography') : t('references.insertBibliography')}
                </span>
              </button>
            </div>


            {formOpen && (
              <SourceForm
                form={form}
                setForm={setForm}
                onSubmit={handleSaveSource}
                onCancel={() => {
                  setForm(EMPTY_FORM);
                  setFormOpen(false);
                }}
              />
            )}
            {sources.length === 0 ? (
              <p className="ow-outline-empty">{t('references.sourcesEmpty')}</p>
            ) : (
              sources.map((src) => {
                const count =
                  citationCounts.get(`id:${src.id}`) ??
                  citationCounts.get(`key:${src.citationKey.toLowerCase()}`) ??
                  0;
                // Checked again on the way to the DOM: a source may reach the
                // list through a path no form has validated.
                const safeUrl = normalizeSourceUrl(src.url);
                return (
                  <article key={src.id} className="ow-comment-card ow-reference-card ow-source-card">
                    <div className="ow-comment-card-head">
                      <span className="ow-reference-key-badge ow-tabular">[{src.citationKey}]</span>
                      <div className="ow-comment-actions">
                        <span className="ow-source-cite-count ow-tabular">
                          {tWith('references.citedCount', { count })}
                        </span>
                        <button
                          type="button"
                          className="ow-tool-btn"
                          onClick={() => handleEditSource(src)}
                          title={t('references.editSourceTitle')}
                          aria-label={t('references.editSourceTitle')}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="ow-tool-btn ow-btn-danger-subtle"
                          onClick={() => handleDeleteSource(src.id)}
                          title={t('references.deleteSource')}
                          aria-label={t('references.deleteSource')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="ow-source-card-title">{src.title || src.citationKey}</div>
                    <div className="ow-source-card-meta">
                      {[src.author, src.year, src.publisher].filter(Boolean).join(' · ')}
                    </div>
                    {safeUrl && (
                      <a
                        className="ow-source-card-url"
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={11} />
                        <span>{safeUrl}</span>
                      </a>
                    )}

                    <div className="ow-source-card-actions">
                      <button
                        type="button"
                        className="ow-btn ow-btn-compact ow-btn-primary"
                        disabled={!editor}
                        onClick={() => handleCiteSource(src)}
                      >
                        <Quote size={12} />
                        <span>{t('references.citeBtn')}</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
  );
};
