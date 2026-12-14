import React from 'react';
import { BarChart3, X } from 'lucide-react';
import { useI18n } from '../i18n/context';
import type { DocumentMetrics } from '../types/document';

interface StatsDrawerProps {
  metrics: DocumentMetrics;
  totalPages: number;
  currentPage: number;
  selectedWords: number;
  openChangesCount: number;
  openCommentsCount: number;
  onClose: () => void;
}

/**
 * Rich writing & readability statistics drawer rendered in the workbench right
 * rail (`View -> Statistics` or clicking the status bar metrics summary).
 */
export const StatsDrawer: React.FC<StatsDrawerProps> = ({
  metrics,
  totalPages,
  currentPage,
  selectedWords,
  openChangesCount,
  openCommentsCount,
  onClose,
}) => {
  const { t, tWith } = useI18n();
  const sentences = metrics.sentences ?? 0;
  const speakingMinutes = metrics.speakingMinutes ?? Math.max(0, Math.ceil(metrics.words / 130));
  const headings = metrics.headings ?? 0;
  const tables = metrics.tables ?? 0;
  const images = metrics.images ?? 0;
  const footnotes = metrics.footnotes ?? 0;
  const readability = metrics.readabilityScore;

  const readabilityLabel =
    readability === null || readability === undefined
      ? t('stats.readabilityNone')
      : readability >= 65
        ? tWith('stats.readabilityEasy', { score: readability })
        : readability >= 40
          ? tWith('stats.readabilityStandard', { score: readability })
          : tWith('stats.readabilityDense', { score: readability });

  return (
    <aside className="ow-rail ow-stats-drawer" aria-label={t('stats.drawerAriaLabel')}>
      <div className="ow-rail-header">
        <div className="ow-changes-rail-title">
          <BarChart3 size={14} aria-hidden="true" />
          <h3>{t('stats.drawerTitle')}</h3>
        </div>
        <button
          type="button"
          className="ow-tool-btn"
          onClick={onClose}
          title={t('stats.closeTitle')}
          aria-label={t('stats.closeTitle')}
        >
          <X size={14} />
        </button>
      </div>

      <div className="ow-stats-drawer-body">
        <section className="ow-stats-group">
          <h4>{t('stats.groupVolume')}</h4>
          <dl className="ow-stats-grid">
            <dt>{t('statusBar.statWords')}</dt>
            <dd data-stat="words">{metrics.words}</dd>
            {selectedWords > 0 && (
              <>
                <dt>{t('stats.selectedWords')}</dt>
                <dd data-stat="selected-words">{selectedWords}</dd>
              </>
            )}
            <dt>{t('statusBar.statCharactersWithSpaces')}</dt>
            <dd data-stat="chars">{metrics.characters}</dd>
            <dt>{t('statusBar.statCharactersNoSpaces')}</dt>
            <dd data-stat="chars-no-spaces">{metrics.charactersNoSpaces}</dd>
            <dt>{t('stats.sentences')}</dt>
            <dd data-stat="sentences">{sentences}</dd>
            <dt>{t('statusBar.statParagraphs')}</dt>
            <dd data-stat="paragraphs">{metrics.paragraphs}</dd>
          </dl>
        </section>

        <section className="ow-stats-group">
          <h4>{t('stats.groupPacing')}</h4>
          <dl className="ow-stats-grid">
            <dt>{t('statusBar.statPages')}</dt>
            <dd>{tWith('statusBar.pageOfTotal', { page: currentPage, total: totalPages })}</dd>
            <dt>{t('statusBar.statReadingTime')}</dt>
            <dd>{metrics.readingMinutes} min</dd>
            <dt>{t('stats.speakingTime')}</dt>
            <dd>{speakingMinutes} min</dd>
            <dt>{t('stats.readability')}</dt>
            <dd data-stat="readability">{readabilityLabel}</dd>
          </dl>
        </section>

        <section className="ow-stats-group">
          <h4>{t('stats.groupStructure')}</h4>
          <dl className="ow-stats-grid">
            <dt>{t('stats.headings')}</dt>
            <dd>{headings}</dd>
            <dt>{t('stats.tables')}</dt>
            <dd>{tables}</dd>
            <dt>{t('stats.images')}</dt>
            <dd>{images}</dd>
            <dt>{t('stats.footnotes')}</dt>
            <dd>{footnotes}</dd>
            <dt>{t('stats.openChanges')}</dt>
            <dd>{openChangesCount}</dd>
            <dt>{t('stats.openComments')}</dt>
            <dd>{openCommentsCount}</dd>
          </dl>
        </section>
      </div>
    </aside>
  );
};
