import React, { useState, useEffect, useRef } from 'react';
import { normalizePageSetup } from '../core/pageSetup';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks } from '../core/pagination';
import { useI18n } from '../i18n/context';
import type { PageSetup } from '../types/document';
import { SuiteModal } from './SuiteModal';

interface GoToModalProps {
  editor: any;
  pageSetup?: PageSetup;
  onClose: () => void;
}

interface HeadingItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  page: number;
  index: number;
  pos: number;
}

export const GoToModal: React.FC<GoToModalProps> = ({
  editor,
  pageSetup,
  onClose,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'page' | 'heading'>('page');
  const [pageInput, setPageInput] = useState('1');
  const [headings, setHeadings] = useState<HeadingItem[]>([]);
  const [pagePositions, setPagePositions] = useState<number[]>([1]);
  const [selectedHeadingIndex, setSelectedHeadingIndex] = useState(-1);
  const [totalPages, setTotalPages] = useState(1);
  const inputRef = useRef<HTMLInputElement>(null);

  // Compute deterministic page slices + exact heading ProseMirror offsets
  useEffect(() => {
    if (!editor?.state?.doc) return;
    const setup = normalizePageSetup(pageSetup);
    const html = typeof editor.getHTML === 'function' ? editor.getHTML() : '';
    const blocks = splitTopLevelHtmlBlocks(html);
    const pages = paginateHtmlBlocks(blocks, setup);
    setTotalPages(Math.max(1, pages.length));

    // Record exact ProseMirror positions of top-level blocks and H1-H3 headings
    const docHeadings: Array<{ level: 1 | 2 | 3; text: string; pos: number }> = [];
    const topPositions: Array<{ text: string; pos: number }> = [];
    editor.state.doc.forEach((node: any, offset: number) => {
      const text = (node.textContent ?? '').trim();
      topPositions.push({ text, pos: offset + 1 });
    });
    editor.state.doc.descendants((node: any, pos: number) => {
      if (node.type.name === 'heading' && node.attrs?.level >= 1 && node.attrs?.level <= 3) {
        const text = (node.textContent ?? '').trim();
        if (text) {
          docHeadings.push({ level: node.attrs.level, text, pos: pos + 1 });
        }
      }
      return true;
    });

    // Map each paginated HTML heading back to its page number in sequence
    const headingPageMap = new Map<number, number>();
    let hOrdinal = 0;
    const computedPagePositions: number[] = [];
    let topCursor = 0;
    for (const p of pages) {
      let pagePos = topPositions[Math.min(topCursor, Math.max(0, topPositions.length - 1))]?.pos ?? 1;
      let matchedFirst = false;
      for (const blockHtml of p.htmlBlocks) {
        const plain = blockHtml.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (!matchedFirst && plain) {
          const foundIdx = topPositions.findIndex(
            (item, idx) => idx >= topCursor && item.text.replace(/\s+/g, ' ').trim() === plain,
          );
          if (foundIdx >= 0) {
            pagePos = topPositions[foundIdx]!.pos;
            topCursor = foundIdx + 1;
            matchedFirst = true;
          }
        }
        const headingMatches = blockHtml.match(/<h[1-3]\b/gi);
        if (headingMatches) {
          for (let k = 0; k < headingMatches.length; k += 1) {
            headingPageMap.set(hOrdinal++, p.pageNumber);
          }
        }
      }
      computedPagePositions.push(pagePos);
    }

    setPagePositions(computedPagePositions.length > 0 ? computedPagePositions : [1]);
    setHeadings(
      docHeadings.map((h, idx) => ({
        id: `heading-${idx}`,
        level: h.level,
        text: h.text,
        page: headingPageMap.get(idx) ?? 1,
        index: idx,
        pos: h.pos,
      })),
    );
  }, [editor, pageSetup]);

  useEffect(() => {
    if (activeTab === 'page') {
      inputRef.current?.focus();
    }
  }, [activeTab]);

  const handlePageGo = () => {
    const pageNum = parseInt(pageInput, 10);
    if (isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) return;

    const previewCards = typeof document !== 'undefined' ? document.querySelectorAll('.ow-page-card') : null;
    const card = previewCards?.[pageNum - 1] as HTMLElement | undefined;
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (editor?.chain) {
      const targetPos = pagePositions[pageNum - 1] ?? 1;
      editor.chain().focus().setTextSelection(targetPos).scrollIntoView().run();
    }
    onClose();
  };

  const handleHeadingGo = (index: number) => {
    const heading = headings[index];
    if (!heading) return;

    if (editor?.chain) {
      editor.chain().focus().setTextSelection(heading.pos).scrollIntoView().run();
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