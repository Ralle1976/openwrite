import React from 'react';
import { useI18n } from '../../i18n/context';

export interface SourceFormState {
  editingId: string | null;
  citationKey: string;
  author: string;
  title: string;
  year: string;
  publisher: string;
  url: string;
}

export const EMPTY_FORM: SourceFormState = {
  editingId: null,
  citationKey: '',
  author: '',
  title: '',
  year: '',
  publisher: '',
  url: '',
};

interface SourceFormProps {
  form: SourceFormState;
  setForm: React.Dispatch<React.SetStateAction<SourceFormState>>;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

/** The add/edit form of the sources tab; controlled by the tab component. */
export const SourceForm: React.FC<SourceFormProps> = ({ form, setForm, onSubmit, onCancel }) => {
  const { t } = useI18n();
  return (
    <form className="ow-comment-composer ow-source-form" onSubmit={onSubmit}>
                <div className="ow-source-form-title">
                  {form.editingId ? t('references.editSourceTitle') : t('references.newSourceTitle')}
                </div>
                <input
                  type="text"
                  className="ow-comment-author-input"
                  value={form.author}
                  onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
                  placeholder={t('references.fieldAuthor')}
                  aria-label={t('references.fieldAuthor')}
                />
                <input
                  type="text"
                  className="ow-comment-author-input"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder={t('references.fieldTitle')}
                  aria-label={t('references.fieldTitle')}
                  autoFocus
                />
                <div className="ow-source-form-row">
                  <input
                    type="text"
                    className="ow-comment-author-input"
                    value={form.year}
                    onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                    placeholder={t('references.fieldYear')}
                    aria-label={t('references.fieldYear')}
                  />
                  <input
                    type="text"
                    className="ow-comment-author-input"
                    value={form.citationKey}
                    onChange={(e) => setForm((f) => ({ ...f, citationKey: e.target.value }))}
                    placeholder={t('references.fieldKey')}
                    aria-label={t('references.fieldKey')}
                  />
                </div>
                <input
                  type="text"
                  className="ow-comment-author-input"
                  value={form.publisher}
                  onChange={(e) => setForm((f) => ({ ...f, publisher: e.target.value }))}
                  placeholder={t('references.fieldPublisher')}
                  aria-label={t('references.fieldPublisher')}
                />
                <input
                  type="url"
                  className="ow-comment-author-input"
                  value={form.url}
                  onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder={t('references.fieldUrl')}
                  aria-label={t('references.fieldUrl')}
                />
                <div className="ow-comment-composer-actions">
                  <button
                    type="button"
                    className="ow-btn ow-btn-compact"
                    onClick={onCancel}
                  >
                    {t('comments.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="ow-btn ow-btn-primary ow-btn-compact"
                    disabled={!form.title.trim() && !form.author.trim() && !form.citationKey.trim()}
                  >
                    {t('references.saveSource')}
                  </button>
                </div>
    </form>
  );
};
