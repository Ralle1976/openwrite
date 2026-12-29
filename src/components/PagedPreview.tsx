import React, { useEffect, useMemo, useRef } from 'react';
import { HeaderFooterBand } from './HeaderFooterBand';
import { PageWatermarkOverlay } from './PageWatermarkOverlay';
import { sanitizeImportedHtml } from '../core/htmlSanitizer';
import { pageBorderSurfaceStyle, pageColumnsBodyStyle } from '../core/pageLayoutCss';
import type { BandSlot } from '../hooks/useBandEditing';
import { resolveHeaderFooter } from '../core/headerFooterTemplate';
import { bandsForPage, getEffectivePageDimensions, isFirstPageBand, isEvenPageBand } from '../core/pageSetup';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks } from '../core/pagination';
import { renderFootnotesAreaHtml } from '../core/footnotes';
import { resolveBibliographyInHtml } from '../core/sources';
import { resolveTocInHtml } from '../core/toc';
import { useI18n } from '../i18n/context';
import type { DocumentSource, PageSetup, TipTapNode } from '../types/document';

interface PagedPreviewProps {
  title: string;
  html: string;
  doc?: TipTapNode;
  sources?: DocumentSource[];
  pageSetup: PageSetup;
  /** The bands as the template keeps them: a merge record stands projected in `pageSetup` while the open fields edit the template. */
  templatePageSetup: PageSetup;
  zoom: number;
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author: string;
  /** The one band slot of the app; the running bands are edited on the page. */
  bandSlot?: BandSlot | null;
  onCurrentPageChange?: (pageNumber: number) => void;
}

export const PagedPreview: React.FC<PagedPreviewProps> = ({
  title,
  html,
  doc,
  sources = [],
  pageSetup,
  templatePageSetup,
  zoom,
  author,
  bandSlot = null,
  onCurrentPageChange,
}) => {
  const { t } = useI18n();
  const stackRef = useRef<HTMLDivElement>(null);

  const resolvedHtml = useMemo(() => {
    const safeHtml = sanitizeImportedHtml(html);
    const withToc = doc
      ? resolveTocInHtml(safeHtml, doc, pageSetup, {
          defaultTitle: t('toc.title'),
          emptyLabel: t('toc.empty'),
        })
      : safeHtml;
    return resolveBibliographyInHtml(withToc, sources, {
      defaultTitle: t('references.bibliographyTitle'),
      emptyLabel: t('references.bibliographyEmpty'),
    });
  }, [doc, html, pageSetup, sources, t]);

  const pages = useMemo(() => {
    const blocks = splitTopLevelHtmlBlocks(resolvedHtml);
    return paginateHtmlBlocks(blocks, pageSetup);
  }, [resolvedHtml, pageSetup]);

  const dimensions = useMemo(() => getEffectivePageDimensions(pageSetup), [pageSetup]);
  const totalPages = pages.length;
  const paddingStyle = `${pageSetup.marginsMm.top}mm ${pageSetup.marginsMm.right}mm ${pageSetup.marginsMm.bottom}mm ${pageSetup.marginsMm.left}mm`;

  useEffect(() => {
    if (!onCurrentPageChange) return;
    const stack = stackRef.current;
    const scrollParent = stack?.closest<HTMLElement>('.ow-canvas-scroll');
    const detectVisiblePage = () => {
      if (!stack) return;
      const cards = Array.from(stack.querySelectorAll<HTMLElement>('.ow-page-card'));
      if (cards.length === 0) {
        onCurrentPageChange(1);
        return;
      }
      const viewportMid = scrollParent
        ? scrollParent.getBoundingClientRect().top + scrollParent.clientHeight * 0.35
        : window.innerHeight * 0.35;
      let active = 1;
      for (let i = 0; i < cards.length; i += 1) {
        const rect = cards[i].getBoundingClientRect();
        if (rect.top <= viewportMid) active = i + 1;
      }
      onCurrentPageChange(Math.min(Math.max(1, active), totalPages));
    };
    detectVisiblePage();
    if (!scrollParent) return;
    scrollParent.addEventListener('scroll', detectVisiblePage, { passive: true });
    return () => scrollParent.removeEventListener('scroll', detectVisiblePage);
  }, [onCurrentPageChange, totalPages]);

  const handlePreviewClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      'a.ow-toc-link[data-toc-heading-index]',
    );
    if (!link) return;
    event.preventDefault();
    const index = Number(link.getAttribute('data-toc-heading-index'));
    if (!Number.isFinite(index)) return;
    const headings = stackRef.current?.querySelectorAll('.ow-page-body h1, .ow-page-body h2, .ow-page-body h3');
    const target = headings?.[index];
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      ref={stackRef}
      className="ow-paged-stack"
      aria-label={t('preview.ariaLabel')}
      style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
      onClick={handlePreviewClick}
    >
      {pages.map((page) => {
        const ctx = {
          title,
          page: page.pageNumber,
          total: totalPages,
          pageSize: pageSetup.pageSize,
          orientation: pageSetup.orientation,
          author,
        };
        const bands = bandsForPage(pageSetup, page.pageNumber);
        const template = bandsForPage(templatePageSetup, page.pageNumber);
        const header = resolveHeaderFooter(bands.header, ctx);
        const footer = resolveHeaderFooter(bands.footer, ctx);

        return (
          <article
            key={page.pageNumber}
            className={`ow-page-card is-${pageSetup.pageSize.toLowerCase()} is-${pageSetup.orientation}`}
            data-has-page-border={pageSetup.pageBorder ? 'true' : undefined}
            style={{
              width: `${dimensions.widthMm}mm`,
              minHeight: `${dimensions.heightMm}mm`,
              padding: paddingStyle,
              ...pageBorderSurfaceStyle(pageSetup),
            }}
          >
            <PageWatermarkOverlay pageSetup={pageSetup} />
            {header && (
              <HeaderFooterBand
                band="header"
                page={page.pageNumber}
                firstPage={page.pageNumber === 1 && isFirstPageBand(pageSetup, 'header')}
                evenPage={page.pageNumber % 2 === 0 && isEvenPageBand(pageSetup, 'header')}
                config={bands.header}
                template={template.header}
                resolved={header}
                context={ctx}
                slot={bandSlot}
                tabIndex={page.pageNumber === 1 ? 0 : -1}
              />
            )}
            <div
              className="ow-page-body ow-prose ProseMirror"
              data-columns={pageSetup.columns && pageSetup.columns.count > 1 ? String(pageSetup.columns.count) : undefined}
              style={pageColumnsBodyStyle(pageSetup)}
              dangerouslySetInnerHTML={{
                __html: page.htmlBlocks.join('') + renderFootnotesAreaHtml(page.notes),
              }}
            />
            {footer && (
              <HeaderFooterBand
                band="footer"
                page={page.pageNumber}
                firstPage={page.pageNumber === 1 && isFirstPageBand(pageSetup, 'footer')}
                evenPage={page.pageNumber % 2 === 0 && isEvenPageBand(pageSetup, 'footer')}
                config={bands.footer}
                template={template.footer}
                resolved={footer}
                context={ctx}
                slot={bandSlot}
                tabIndex={page.pageNumber === 1 ? 0 : -1}
              />
            )}
          </article>
        );
      })}
    </div>
  );
};
