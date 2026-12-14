import React, { useRef, useState } from 'react';
import { DOCUMENT_TEMPLATES, type DocumentTemplateId } from '../core/templates';
import type { LibraryEntry } from '../core/documentLibrary';
import { useI18n } from '../i18n/context';
import { TEMPLATE_KEYS } from '../i18n/templateKeys';
import { SuiteModal } from './SuiteModal';
import type { UseDocumentLibrary } from '../hooks/useDocumentLibrary';

interface LibraryModalProps {
  library: UseDocumentLibrary;
  onClose: () => void;
}

/**
 * The local document library over the workbench: the documents stand in one
 * list, a new document starts blank or from a template, and the backup
 * section exports and imports the whole library as one file. The hook does
 * the work; the modal only collects the clicks.
 */
export const LibraryModal: React.FC<LibraryModalProps> = ({ library, onClose }) => {
  const { t, tWith, locale } = useI18n();
  const {
    entries,
    activeEntryId,
    keeping,
    saveActiveToLibrary,
    openLibraryEntry,
    createLibraryDocument,
    renameEntry,
    duplicateEntry,
    deleteEntry,
    discardLibrary,
    exportBundle,
    importBundle,
  } = library;

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [templateId, setTemplateId] = useState<DocumentTemplateId>('blank');
  const bundleInputRef = useRef<HTMLInputElement>(null);

  const formatDate = (raw: string) =>
    new Date(raw).toLocaleString(locale === 'de' ? 'de-DE' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const startRename = (id: string, title: string) => {
    setRenamingId(id);
    setRenameValue(title);
  };

  const submitRename = (id: string) => {
    renameEntry(id, renameValue);
    setRenamingId(null);
    setRenameValue('');
  };

  const createFromTemplate = (id: DocumentTemplateId) => {
    const tpl = DOCUMENT_TEMPLATES.find((candidate) => candidate.id === id);
    if (tpl) createLibraryDocument(tpl);
  };

  const onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void importBundle(file);
    e.target.value = '';
  };

  const removeEntry = (id: string) => {
    deleteEntry(id);
    setConfirmDeleteId(null);
  };

  const stopDiscard = () => setConfirmDiscard(false);

  const entryRow = (entry: LibraryEntry) => {
    const renaming = renamingId === entry.id;
    return (
      <li key={entry.id} className={`ow-library-row${entry.id === activeEntryId ? ' is-active' : ''}`}>
        <div className="ow-library-entry">
          {renaming ? (
            <form
              className="ow-library-rename"
              onSubmit={(e) => {
                e.preventDefault();
                submitRename(entry.id);
              }}
            >
              <input
                value={renameValue}
                autoFocus
                aria-label={t('library.renameInputAriaLabel')}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setRenamingId(null);
                    setRenameValue('');
                  }
                }}
              />
            </form>
          ) : (
            <span className="ow-library-entry-title">
              {entry.title || t('library.untitled')}
              {entry.id === activeEntryId && (
                <span className="ow-library-badge" title={t('library.activeBadgeTitle')}>
                  {t('library.activeBadge')}
                </span>
              )}
            </span>
          )}
          <span className="ow-library-entry-meta">
            {tWith('library.words', { count: entry.wordCount })}
            {' · '}
            {formatDate(entry.updatedAt)}
          </span>
        </div>
        <div className="ow-library-entry-actions">
          <button type="button" onClick={() => openLibraryEntry(entry.id)}>
            {t('library.openAction')}
          </button>
          <button type="button" onClick={() => startRename(entry.id, entry.title)}>
            {t('library.rename')}
          </button>
          <button type="button" onClick={() => duplicateEntry(entry.id)}>
            {t('library.duplicate')}
          </button>
          {confirmDeleteId === entry.id ? (
            <button type="button" className="ow-danger" onClick={() => removeEntry(entry.id)}>
              {t('library.deleteConfirm')}
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmDeleteId(entry.id)}>
              {t('library.delete')}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <SuiteModal
      title={t('library.title')}
      onClose={onClose}
      size="wide"
      dialogClassName="ow-library-dialog"
    >
      {!keeping && (
        <p className="ow-library-notice" role="status">
          {t('library.keepingOff')}
        </p>
      )}
      <div className="ow-library-columns">
        <section className="ow-library-main" aria-label={t('library.sectionDocuments')}>
          <h3>{t('library.sectionDocuments')}</h3>
          {entries.length === 0 ? (
            <p className="ow-library-empty">{t('library.empty')}</p>
          ) : (
            <ul className="ow-library-list">{entries.map((entry) => entryRow(entry))}</ul>
          )}
        </section>
        <aside className="ow-library-side">
          <section aria-label={t('library.sectionNew')}>
            <h3>{t('library.sectionNew')}</h3>
            <button type="button" onClick={() => createFromTemplate('blank')}>
              {t('library.newBlank')}
            </button>
            <p className="ow-library-side-label">{t('library.newTemplate')}</p>
            <div className="ow-library-new-template">
              <select
                value={templateId}
                aria-label={t('library.newTemplate')}
                onChange={(e) => setTemplateId(e.target.value as DocumentTemplateId)}
              >
                {DOCUMENT_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {t(TEMPLATE_KEYS[tpl.id].name)}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => createFromTemplate(templateId)}>
                {t('library.create')}
              </button>
            </div>
            <p className="ow-library-side-label">{t('library.save')}</p>
            <button type="button" onClick={saveActiveToLibrary}>
              {t('library.save')}
            </button>
          </section>
          <section aria-label={t('library.sectionBackup')}>
            <h3>{t('library.sectionBackup')}</h3>
            <button type="button" onClick={exportBundle}>
              {t('library.export')}
            </button>
            <p className="ow-library-side-label">{t('library.import')}</p>
            <input
              ref={bundleInputRef}
              type="file"
              accept=".json"
              aria-label={t('library.importInputAriaLabel')}
              onChange={onImportFile}
            />
            {confirmDiscard ? (
              <div className="ow-library-confirm-row">
                <button type="button" className="ow-danger" onClick={discardLibrary}>
                  {t('library.discardConfirm')}
                </button>
                <button type="button" onClick={stopDiscard}>
                  {t('comments.cancel')}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDiscard(true)}>
                {t('library.discard')}
                </button>
            )}
          </section>
        </aside>
      </div>
    </SuiteModal>
  );
};
