import React, { useState, useEffect, useRef } from 'react';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';

interface GoToModalProps {
  editor: any;
  pageSetup: any;
  onClose: () => void;
}

interface HeadingItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  page: number;
  index: number;
}

export const GoToModal: React.FC<GoToModalProps> = ({
  editor,
  pageSetup,
  onClose,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'page' | 'heading'>('page');
  const [pageInput, setPageInput] = useState('');
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [selectedHeadingIndex, setSelectedHeadingIndex] = useState(-1);
  const [totalPages, setTotalPages] = useState(1);
  const inputRef = useRef<HTMLInputElement>(null);

  // Extract headings and compute page numbers
  useEffect(() => {
    const extracted: HeadingItem[] = [];
    let headingIndex = 0;

    function walk(node: any, page: number = 1) {
      if (node.type === 'heading' && node.attrs?.level >= 1 && node.attrs?.level <= 3) {
        const text = getTextContent(node) ?? '';
        if (text.trim()) {
          extracted.push({
            id: node.attrs?.id ?? `heading-${headingIndex}`,
            level: node.attrs.level,
            text: text.trim(),
            page,
            index: headingIndex,
          });
          headingIndex++;
        }
      }
      if (node.content) {
        for (const child of node.content) {
          walk(child, page);
        }
      }
    }

    walk(editor.state.doc);
    setHeadings(extracted);

    // Estimate total pages from pagination
    // This is a rough estimate - in reality we'd use the paginator
    const pageSize = pageSetup?.pageSize === 'A4' ? 297 : 279.4;
    const margins = pageSetup?.marginsMm ?? { top: 18, bottom: 18 };
    const contentHeight = pageSize - margins.top - margins.bottom;
    const estimatedPages = Math.max(1, Math.ceil(extracted.length * 1.5 / (contentHeight / 20)));
    setTotalPages(estimatedPages);
  }, [editor, pageSetup]);

  useEffect(() => {
    if (activeTab === 'page') {
      inputRef.current?.focus();
    }
  }, [activeTab]);

  const handlePageGo = () => {
    const pageNum = parseInt(pageInput, 10);
    if (isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) return;

    // Navigate to page - scroll to the page in paged preview or find position in write mode
    // For now, we'll use a simple approach
    const targetPos = estimatePositionForPage(pageNum, editor.state.doc);
    editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run();
    onClose();
  };

  const handleHeadingGo = (index: number) => {
    const heading = headings[index];
    if (!heading) return;

    // Navigate to heading
    const targetPos = findHeadingPosition(editor.state.doc, heading.id);
    if (targetPos !== -1) {
      editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run();
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (activeTab === 'page') {
        handlePageGo();
      } else if (selectedHeadingIndex >= 0) {
        handleHeadingGo(selectedHeadingIndex);
      }
    } else if (e.key === 'ArrowDown' && activeTab === 'heading') {
      e.preventDefault();
      setSelectedHeadingIndex(Math.min(selectedHeadingIndex + 1, headings.length - 1));
    } else if (e.key === 'ArrowUp' && activeTab === 'heading') {
      e.preventDefault();
      setSelectedHeadingIndex(Math.max(selectedHeadingIndex - 1, -1));
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <SuiteModal
      title={t('goto.title')}
      titleId="ow-goto-title"
      closeLabel={t('goto.closeLabel')}
      onClose={onClose}
      size="small"
      onKeyDown={handleKeyDown}
    >
      <div className="ow-goto-modal">
        <div className="ow-goto-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'page'}
            aria-controls="ow-goto-page-panel"
            id="ow-goto-page-tab"
            className={`ow-goto-tab ${activeTab === 'page' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('page')}
          >
            {t('goto.pageTab')}
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'heading'}
            aria-controls="ow-goto-heading-panel"
            id="ow-goto-heading-tab"
            className={`ow-goto-tab ${activeTab === 'heading' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('heading')}
          >
            {t('goto.headingTab')}
          </button>
        </div>

        <div
          role="tabpanel"
          id="ow-goto-page-panel"
          aria-labelledby="ow-goto-page-tab"
          className={activeTab === 'page' ? '' : 'hidden'}
        >
          <label className="ow-goto-field">
            <span>{t('goto.pageLabel')}</span>
            <input
              ref={inputRef}
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              placeholder={t('goto.pagePlaceholder')}
              aria-label={t('goto.pageAria')}
            />
            <span className="ow-goto-page-total">{t('goto.ofTotal').replace('{total}', String(totalPages))}</span>
          </label>
          <button
            type="button"
            className="ow-btn ow-btn-primary"
            onClick={handlePageGo}
            disabled={!pageInput || parseInt(pageInput, 10) < 1 || parseInt(pageInput, 10) > totalPages}
          >
            {t('goto.go')}
          </button>
        </div>

        <div
          role="tabpanel"
          id="ow-goto-heading-panel"
          aria-labelledby="ow-goto-heading-tab"
          className={activeTab === 'heading' ? '' : 'hidden'}
        >
          {headings.length === 0 ? (
            <p className="ow-goto-no-headings">{t('goto.noHeadings')}</p>
          ) : (
            <div className="ow-goto-headings-list" role="listbox" aria-label={t('goto.headingsListAria')}>
              {headings.map((heading, index) => (
                <button
                  key={heading.id}
                  role="option"
                  aria-selected={selectedHeadingIndex === index}
                  className={`ow-goto-heading-item ${selectedHeadingIndex === index ? 'is-selected' : ''} level-${heading.level}`}
                  onClick={() => handleHeadingGo(index)}
                  onMouseEnter={() => setSelectedHeadingIndex(index)}
                >
                  <span className="ow-goto-heading-level">H{heading.level}</span>
                  <span className="ow-goto-heading-text">{heading.text}</span>
                  <span className="ow-goto-heading-page">{t('goto.page')} {heading.page}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </SuiteModal>
  );
};

/** Estimate document position for a given page number. */
function estimatePositionForPage(pageNum: number, doc: any): number {
  // Rough estimation: each page holds ~40 lines, each paragraph ~5 lines
  // This is a placeholder - real implementation would use paginator
  const paragraphs: any[] = [];
  doc.descendants((node: any) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      paragraphs.push(node);
    }
    return true;
  });

  const parasPerPage = 8;
  const targetIndex = (pageNum - 1) * parasPerPage;
  if (targetIndex >= paragraphs.length) return doc.content.size - 1;

  // Find position of that paragraph
  let pos = 0;
  let found = false;
  doc.descendants((node: any, p: number) => {
    if (!found && (node.type.name === 'paragraph' || node.type.name === 'heading')) {
      if (paragraphs.indexOf(node) === targetIndex) {
        pos = p;
        found = true;
        return false;
      }
    }
    return true;
  });
  return pos;
}

/** Find position of a heading by ID. */
function findHeadingPosition(doc: any, headingId: string): number {
  let pos = -1;
  doc.descendants((node: any, p: number) => {
    if (node.type.name === 'heading' && node.attrs?.id === headingId) {
      pos = p;
      return false;
    }
    return true;
  });
  return pos;
}

/** Get text content from a TipTap node recursively. */
function getTextContent(node: any): string {
  if (node.text) return node.text;
  if (node.content) {
    return node.content.map(getTextContent).join('');
  }
  return '';
}