import React, { useMemo, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { BookMarked, X } from 'lucide-react';
import { collectFootnoteEntries, collectFootnoteReferenceIds } from '../core/footnotes';
import { extractPlainText } from '../core/metrics';
import { useI18n } from '../i18n/context';
import type { DocumentSource, TipTapNode } from '../types/document';
import { FootnotesTab, type FootnoteListEntry } from './references/FootnotesTab';
import { SourcesTab } from './references/SourcesTab';

export interface ReferencesRailProps {
  editor: Editor | null;
  docSnapshot: TipTapNode;
  sources: DocumentSource[];
  onSourcesChange: React.Dispatch<React.SetStateAction<DocumentSource[]>>;
  onStatusMessage: (message: string) => void;
  onCloseMobile?: () => void;
}

type ReferencesTab = 'footnotes' | 'sources';

/**
 * Integrated Footnotes & Sources Manager rail (alongside Outline, Comments, and Changes).
 */
export const ReferencesRail: React.FC<ReferencesRailProps> = ({
  editor,
  docSnapshot,
  sources,
  onSourcesChange,
  onStatusMessage,
  onCloseMobile,
}) => {
  const { t, tWith } = useI18n();
  const [activeTab, setActiveTab] = useState<ReferencesTab>('footnotes');

  const footnoteItems = useMemo<FootnoteListEntry[]>(() => {
    const entries = collectFootnoteEntries(docSnapshot);
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const orderedIds: string[] = [];
    const seen = new Set<string>();
    for (const refId of collectFootnoteReferenceIds(docSnapshot)) {
      if (byId.has(refId) && !seen.has(refId)) {
        seen.add(refId);
        orderedIds.push(refId);
      }
    }
    for (const entry of entries) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        orderedIds.push(entry.id);
      }
    }
    let fnOrdinal = 0;
    let enOrdinal = 0;
    return orderedIds.map((id) => {
      const entry = byId.get(id)!;
      const ordinal = entry.kind === 'endnote' ? (enOrdinal += 1) : (fnOrdinal += 1);
      const text = entry.blocks.map((block) => extractPlainText(block)).join('\n').trim();
      return { id, kind: entry.kind, ordinal, text };
    });
  }, [docSnapshot]);

  return (
    <>
      {onCloseMobile && (
        <div
          className="ow-drawer-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside className="ow-comments-rail ow-references-rail" aria-label={t('references.ariaLabel')}>
        <div className="ow-comments-header">
          <div className="ow-comments-header-actions">
            <BookMarked size={14} aria-hidden="true" />
            <span className="ow-rail-title">{t('references.title')}</span>
            <span className="ow-badge ow-tabular">
              {footnoteItems.length + sources.length}
            </span>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              className="ow-tool-btn ow-mobile-only"
              onClick={onCloseMobile}
              aria-label={t('comments.closeAriaLabel')}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="ow-comments-filters ow-references-tabs" role="tablist" aria-label={t('references.tabsAria')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'footnotes'}
            className={`ow-filter-pill ${activeTab === 'footnotes' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('footnotes')}
          >
            {tWith('references.tabFootnotes', { count: footnoteItems.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sources'}
            className={`ow-filter-pill ${activeTab === 'sources' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('sources')}
          >
            {tWith('references.tabSources', { count: sources.length })}
          </button>
        </div>

        {activeTab === 'footnotes' ? (
          <FootnotesTab
            editor={editor}
            footnoteItems={footnoteItems}
            onStatusMessage={onStatusMessage}
          />
        ) : (
          <SourcesTab
            editor={editor}
            docSnapshot={docSnapshot}
            sources={sources}
            onSourcesChange={onSourcesChange}
            onStatusMessage={onStatusMessage}
          />
        )}
      </aside>
    </>
  );
};
