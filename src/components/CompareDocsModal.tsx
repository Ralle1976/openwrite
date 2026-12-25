import React, { useState, useRef, useEffect } from 'react';
import { useI18n } from '../i18n/context';
import {
  compareErrorKey,
  extractParagraphs,
  parseDocToParagraphs,
  computeDiff,
  type DiffOp,
  type DocParagraph,
} from '../core/docCompare';
import { sanitizeImportedHtml } from '../core/htmlSanitizer';
import { SuiteModal } from './SuiteModal';

interface CompareDocsModalProps {
  currentDoc: any;
  onClose: () => void;
  onInsertAsTrackedChanges?: (diff: DiffOp[]) => void;
  author?: string;
}

export const CompareDocsModal: React.FC<CompareDocsModalProps> = ({
  currentDoc,
  onClose,
  onInsertAsTrackedChanges,
  author: _author,
}) => {
  const { t } = useI18n();
  const [secondFile, setSecondFile] = useState<File | null>(null);
  const [currentParas, setCurrentParas] = useState<DocParagraph[]>([]);
  const [secondParas, setSecondParas] = useState<DocParagraph[]>([]);
  const [diff, setDiff] = useState<DiffOp[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>('side-by-side');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCurrentParas(extractParagraphs(currentDoc));
  }, [currentDoc]);

  const openFilePicker = () => {
    if (!loading && fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const loadSecondDocument = async (file: File) => {
    setSecondFile(file);
    setSecondParas([]);
    setDiff([]);
    setError(null);
    setLoading(true);
    setProgress(t('compare.loading'));
    try {
      const paras = await parseDocToParagraphs(file, setProgress);
      setSecondParas(paras);
      setProgress(t('compare.computingDiff'));
      setDiff(computeDiff(currentParas, paras));
      setProgress('');
    } catch (err) {
      setError(t(compareErrorKey(err)));
    } finally {
      setLoading(false);
    }
  };

  const onDrag = (e: React.DragEvent) => {
    e.preventDefault();
    if (!loading) setDragOver(e.type !== 'dragleave');
  };

  const renderPlaceholderRow = (idx: number) => (
    <div key={idx} className="ow-diff-row placeholder">
      <div className="ow-diff-gutter"><span className="ow-diff-badge skip">…</span></div>
      <div className="ow-diff-content">{t('compare.noChange')}</div>
    </div>
  );

  const handleInsertAsTracked = () => {
    if (onInsertAsTrackedChanges) {
      onInsertAsTrackedChanges(diff);
    }
    onClose();
  };

  const renderDiffRow = (op: DiffOp, index: number) => {
    const isEqual = op.type === 'equal';
    const isInsert = op.type === 'insert';
    const isDelete = op.type === 'delete';

    return (
      <div key={index} className={`ow-diff-row ${isEqual ? 'equal' : isInsert ? 'insert' : 'delete'}`}>
        <div className="ow-diff-gutter">
          {isEqual && <span className="ow-diff-line-num">{op.index !== undefined ? op.index + 1 : ''}</span>}
          {isInsert && <span className="ow-diff-badge insert">+</span>}
          {isDelete && <span className="ow-diff-badge delete">−</span>}
        </div>
        <div
          className="ow-diff-content"
          dangerouslySetInnerHTML={{ __html: sanitizeImportedHtml(op.value.html) }}
        />
      </div>
    );
  };

  return (
    <SuiteModal
      title={t('compare.title')}
      titleId="ow-compare-docs-title"
      closeLabel={t('compare.closeLabel')}
      onClose={onClose}
      size="large"
    >
      <div className="ow-compare-modal">
        <input
          ref={fileInputRef}
          id="compare-file-input"
          type="file"
          hidden
          accept=".docx,.odt,.md,.markdown,.txt,.html,.htm,.openwrite.json,.json,.owrite"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void loadSecondDocument(file);
          }}
          disabled={loading}
          aria-label={t('compare.selectFileAria')}
        />
        {!secondFile ? (
          <button
            type="button"
            className={`ow-compare-dropzone${dragOver ? ' is-dragover' : ''}`}
            onClick={openFilePicker}
            onDragEnter={onDrag}
            onDragOver={onDrag}
            onDragLeave={onDrag}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer?.files?.[0];
              if (!loading && file) void loadSecondDocument(file);
            }}
            disabled={loading}
            aria-label={t('compare.selectFileAria')}
          >
            <span className="ow-compare-dropzone-label">
              <span className="ow-compare-icon" aria-hidden="true">📄</span>
              <span>{t('compare.dropOrClick')}</span>
              <span className="ow-compare-formats">{t('compare.supportedFormats')}</span>
            </span>
          </button>
        ) : (
          <>
            <div className="ow-compare-header">
              <div className="ow-compare-file-info">
                <strong>{t('compare.currentDoc')}</strong>
                <span>{currentParas.length} {t('compare.paragraphs')}</span>
              </div>
              <div className="ow-compare-file-info">
                <strong>{t('compare.compareWith')}</strong>
                <span>{secondFile.name} — {secondParas.length} {t('compare.paragraphs')}</span>
              </div>
              <button
                type="button"
                className="ow-btn"
                onClick={openFilePicker}
                disabled={loading}
              >
                {t('compare.changeFile')}
              </button>
            </div>

            {error && (
              <div className="ow-compare-error" role="alert">
                {error}
              </div>
            )}

            {loading && (
              <div className="ow-compare-progress">
                <div className="ow-compare-spinner" />
                <span>{progress}</span>
              </div>
            )}

            {!loading && secondParas.length > 0 && (
              <div className="ow-compare-toolbar">
                <div className="ow-compare-view-toggle" role="group" aria-label={t('compare.viewMode')}>
                  <button
                    type="button"
                    className={`ow-tool-btn ${viewMode === 'side-by-side' ? 'is-active' : ''}`}
                    onClick={() => setViewMode('side-by-side')}
                  >
                    {t('compare.sideBySide')}
                  </button>
                  <button
                    type="button"
                    className={`ow-tool-btn ${viewMode === 'unified' ? 'is-active' : ''}`}
                    onClick={() => setViewMode('unified')}
                  >
                    {t('compare.unified')}
                  </button>
                </div>
                <div className="ow-compare-stats">
                  <span className="stat equal">{diff.filter(d => d.type === 'equal').length} {t('compare.unchanged')}</span>
                  <span className="stat insert">{diff.filter(d => d.type === 'insert').length} {t('compare.added')}</span>
                  <span className="stat delete">{diff.filter(d => d.type === 'delete').length} {t('compare.removed')}</span>
                </div>
              </div>
            )}

            {!loading && diff.length > 0 && (
              <div className="ow-compare-diff" role="region" aria-label={t('compare.diffAria')}>
                {viewMode === 'side-by-side' ? (
                  <div className="ow-compare-side-by-side">
                    <div className="ow-compare-pane">
                      <div className="ow-compare-pane-header">{t('compare.original')}</div>
                      <div className="ow-compare-pane-content">
                        {diff.map((op, idx) =>
                          op.type === 'equal' || op.type === 'delete'
                            ? renderDiffRow(op, idx)
                            : renderPlaceholderRow(idx),
                        )}
                      </div>
                    </div>
                    <div className="ow-compare-pane">
                      <div className="ow-compare-pane-header">{t('compare.modified')}</div>
                      <div className="ow-compare-pane-content">
                        {diff.map((op, idx) =>
                          op.type === 'equal' || op.type === 'insert'
                            ? renderDiffRow(op, idx)
                            : renderPlaceholderRow(idx),
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ow-compare-unified">
                    {diff.map((op, idx) => renderDiffRow(op, idx))}
                  </div>
                )}
              </div>
            )}

            {!loading && secondFile && diff.length === 0 && secondParas.length > 0 && (
              <p className="ow-compare-no-changes">{t('compare.noDifferences')}</p>
            )}

            {onInsertAsTrackedChanges && !loading && diff.length > 0 && (
              <div className="ow-compare-actions">
                <button
                  type="button"
                  className="ow-btn ow-btn-primary"
                  onClick={handleInsertAsTracked}
                >
                  {t('compare.insertAsTracked')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </SuiteModal>
  );
};