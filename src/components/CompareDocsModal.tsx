import React, { useState, useRef, useEffect } from 'react';
import { useI18n } from '../i18n/context';
import { parseDocToParagraphs, computeDiff, type DiffOp, type DocParagraph } from '../core/docCompare';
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
  author,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Extract paragraphs from current document on mount
  useEffect(() => {
    const paras = extractParagraphsSync(currentDoc);
    setCurrentParas(paras);
  }, [currentDoc]);

  function extractParagraphsSync(doc: any): DocParagraph[] {
    const paragraphs: DocParagraph[] = [];
    let index = 0;

    function walk(node: any) {
      if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'blockquote') {
        const text = node.textContent ?? '';
        if (text.trim() || node.type === 'heading') {
          paragraphs.push({
            index: index++,
            text,
            html: nodeToHtmlSync(node),
            nodeType: node.type,
            attrs: node.attrs,
          });
        }
      }
      if (node.content) {
        for (const child of node.content) {
          walk(child);
        }
      }
    }

    walk(doc);
    return paragraphs;
  }

  function nodeToHtmlSync(node: any): string {
    const tag = node.type === 'heading' ? `h${node.attrs?.level ?? 1}` : node.type === 'blockquote' ? 'blockquote' : 'p';
    const content = node.content
      ? node.content.map(nodeToHtmlSync).join('')
      : (node.text ?? '');
    return `<${tag}>${content}</${tag}>`;
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSecondFile(file);
      setError(null);
      loadSecondDocument(file);
    }
  };

  const loadSecondDocument = async (file: File) => {
    setLoading(true);
    setProgress(t('compare.loading'));
    try {
      const paras = await parseDocToParagraphs(file, (stage) => setProgress(stage));
      setSecondParas(paras);
      setProgress(t('compare.computingDiff'));
      const diffResult = computeDiff(currentParas, paras);
      setDiff(diffResult);
      setProgress('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load document');
    } finally {
      setLoading(false);
    }
  };

  const handleInsertAsTracked = () => {
    if (onInsertAsTrackedChanges && author) {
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
          dangerouslySetInnerHTML={{ __html: op.value.html }}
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
        {!secondFile ? (
          <div className="ow-compare-dropzone">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.odt,.md,.markdown,.openwrite.json,.json"
              onChange={handleFileSelect}
              className="ow-compare-file-input"
              disabled={loading}
              aria-label={t('compare.selectFileAria')}
            />
            <label
              htmlFor="compare-file-input"
              className="ow-compare-dropzone-label"
            >
              <div className="ow-compare-icon">📄</div>
              <p>{t('compare.dropOrClick')}</p>
              <p className="ow-compare-formats">{t('compare.supportedFormats')}</p>
            </label>
          </div>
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
                onClick={() => fileInputRef.current?.click()}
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
                        {diff.map((op, idx) => {
                          if (op.type === 'equal' || op.type === 'delete') {
                            return renderDiffRow(op, idx);
                          }
                          return (
                            <div key={idx} className="ow-diff-row placeholder">
                              <div className="ow-diff-gutter"><span className="ow-diff-badge skip">…</span></div>
                              <div className="ow-diff-content">{t('compare.noChange')}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="ow-compare-pane">
                      <div className="ow-compare-pane-header">{t('compare.modified')}</div>
                      <div className="ow-compare-pane-content">
                        {diff.map((op, idx) => {
                          if (op.type === 'equal' || op.type === 'insert') {
                            return renderDiffRow(op, idx);
                          }
                          return (
                            <div key={idx} className="ow-diff-row placeholder">
                              <div className="ow-diff-gutter"><span className="ow-diff-badge skip">…</span></div>
                              <div className="ow-diff-content">{t('compare.noChange')}</div>
                            </div>
                          );
                        })}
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