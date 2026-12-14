import React, { useRef, useState } from 'react';
import { SuiteModal } from './SuiteModal';
import { useI18n } from '../i18n/context';
import type { MergeSourceType } from '../core/mailMergeSource';
import type { MailMerge } from '../hooks/useMailMerge';

export interface MergeModalProps {
  merge: MailMerge;
  onClose: () => void;
}

/**
 * The source modal of the mail merge (`AT-U28`): a CSV per RFC 4180, TSV/OpenGrid
 * clipboard table, or JSON array is read locally, the fields and records are named,
 * and closing hands the focus back and opens the record navigator.
 */
export const MergeModal: React.FC<MergeModalProps> = ({ merge, onClose }) => {
  const { t, tWith } = useI18n();
  const [sourceType, setSourceType] = useState<MergeSourceType>('csv');
  const [pastedText, setPastedText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { source, sourceError } = merge;

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const lower = file.name.toLowerCase();
      const inferred: MergeSourceType = lower.endsWith('.json')
        ? 'json'
        : lower.endsWith('.tsv') || lower.endsWith('.txt')
          ? 'tsv'
          : sourceType;
      void merge.loadSource(file, inferred);
    }
    event.target.value = '';
  };

  const handleApplyPaste = () => {
    if (!pastedText.trim()) return;
    merge.loadSourceText(pastedText);
  };

  const handleLoadSample = () => {
    if (merge.loadSampleSource(false)) {
      setPastedText('');
    }
  };

  const close = () => {
    merge.openNavigator();
    onClose();
  };

  return (
    <SuiteModal
      title={t('merge.title')}
      closeLabel={t('merge.closeTitle')}
      onClose={close}
      size="compact"
      dialogClassName="ow-merge-modal"
    >
      <p className="ow-merge-hint">{t('merge.fileHint')}</p>

      <div className="ow-merge-controls">
        <select
          className="ow-select"
          value={sourceType}
          onChange={(e) => setSourceType(e.target.value as MergeSourceType)}
          aria-label={t('merge.sourceTypeAriaLabel')}
        >
          <option value="csv">{t('merge.typeCsv')}</option>
          <option value="tsv">{t('merge.typeTsv')}</option>
          <option value="json">{t('merge.typeJson')}</option>
        </select>
        <button
          type="button"
          className="ow-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          {t('merge.load')}
        </button>
        <button
          type="button"
          className="ow-btn"
          onClick={handleLoadSample}
        >
          {t('merge.loadSample')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.json"
          style={{ display: 'none' }}
          onChange={handleFile}
        />
      </div>

      <div className="ow-merge-paste-box">
        <label className="ow-merge-fields-label" htmlFor="ow-merge-paste-area">
          {t('merge.pasteLabel')}
        </label>
        <textarea
          id="ow-merge-paste-area"
          className="ow-textarea ow-merge-paste-input"
          rows={4}
          value={pastedText}
          onChange={(event) => setPastedText(event.target.value)}
          placeholder={t('merge.pastePlaceholder')}
        />
        <div className="ow-merge-paste-actions">
          <button
            type="button"
            className="ow-btn"
            disabled={!pastedText.trim()}
            onClick={handleApplyPaste}
          >
            {t('merge.applyPaste')}
          </button>
        </div>
      </div>

      {sourceError && (
        <p className="ow-merge-error" role="alert">
          {sourceError}
        </p>
      )}

      {source && (
        <div className="ow-merge-source">
          <p className="ow-merge-summary">
            {tWith('merge.loaded', { records: source.records.length, fields: source.fieldNames.length })}
          </p>
          <p className="ow-merge-fields-label">{t('merge.fieldsLabel')}</p>
          <ul className="ow-merge-field-list">
            {source.fieldNames.map((field) => (
              <li key={field} className="ow-merge-field-name">
                {'{{'}
                {field}
                {'}}'}
              </li>
            ))}
          </ul>
          <div className="ow-merge-paste-actions">
            <button type="button" className="ow-btn ow-btn-primary" onClick={close}>
              {t('merge.openPreviewBtn')}
            </button>
            <button type="button" className="ow-btn" onClick={merge.clearSource}>
              {t('merge.removeSource')}
            </button>
          </div>
        </div>
      )}
    </SuiteModal>
  );
};
