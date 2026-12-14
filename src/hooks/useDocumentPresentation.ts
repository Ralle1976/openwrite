import { useMemo } from 'react';
import type { Editor } from '@tiptap/react';
import { collectBandChanges } from '../core/bandChangeReview';
import { resolveHeaderFooter } from '../core/headerFooterTemplate';
import { bandsForPage, getEffectivePageDimensions } from '../core/pageSetup';
import { computeDocumentMetrics, extractOutline } from '../core/metrics';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks } from '../core/pagination';
import { serializeBlockHtml } from '../core/htmlSerializer';
import { resolveTocInHtml } from '../core/toc';
import { pendingChanges } from '../extensions/trackChanges';
import { useOptionalI18n } from '../i18n/context';
import { en } from '../i18n/en';
import type { DocumentComment, PageSetup, TipTapNode } from '../types/document';

interface DocumentPresentationArgs {
  docSnapshot: TipTapNode;
  editor: Editor | null;
  title: string;
  pageSetup: PageSetup;
  comments: DocumentComment[];
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author: string;
  /**
   * The projected document of the mail merge record the navigator stands on.
   * While it is present, the metrics and the paged preview describe the
   * projection — the editor keeps its template.
   */
  previewDoc?: TipTapNode | null;
  /** The projected bands of that record; without one the template's bands show. */
  previewPageSetup?: PageSetup | null;
}

/**
 * Everything the layout derives from the document: counts, outline, page
 * geometry, pending change totals, and the running header and footer.
 */
export function useDocumentPresentation({
  docSnapshot,
  editor,
  title,
  pageSetup,
  comments,
  author,
  previewDoc = null,
  previewPageSetup = null,
}: DocumentPresentationArgs) {
  const i18n = useOptionalI18n();
  // The merge projection describes what the preview and the metrics show;
  // without a projection both describe the template.
  const previewedDoc = previewDoc ?? docSnapshot;
  const metrics = useMemo(() => computeDocumentMetrics(previewedDoc), [previewedDoc]);
  const outline = useMemo(() => extractOutline(docSnapshot), [docSnapshot]);
  const pageDimensions = useMemo(() => getEffectivePageDimensions(pageSetup), [pageSetup]);
  const editorHtml = useMemo(() => editor?.getHTML() ?? '', [editor, docSnapshot]);
  const previewHtml = useMemo(() => {
    if (!previewDoc) return editorHtml;
    return (previewDoc.content ?? []).map(serializeBlockHtml).filter(Boolean).join('\n');
  }, [editorHtml, previewDoc]);
  // The bands of the projection ride its body: without a projected document the bands are the template's.
  const previewedPageSetup = previewDoc ? (previewPageSetup ?? pageSetup) : pageSetup;
  const liveTotalPages = useMemo(() => {
    const htmlWithToc = resolveTocInHtml(previewHtml, previewedDoc, previewedPageSetup);
    const blocks = splitTopLevelHtmlBlocks(htmlWithToc);
    return paginateHtmlBlocks(blocks, previewedPageSetup).length;
  }, [previewHtml, previewedDoc, previewedPageSetup]);
  const liveHeaderFooterContext = useMemo(
    () => ({
      title,
      fallbackTitle: i18n?.t('templates.blank.defaultTitle') ?? en['templates.blank.defaultTitle'],
      page: 1,
      total: liveTotalPages,
      pageSize: pageSetup.pageSize,
      orientation: pageSetup.orientation,
      author,
    }),
    [title, i18n, liveTotalPages, pageSetup.pageSize, pageSetup.orientation, author],
  );
  // The sheet shows the first page, so it shows the bands of that page.
  const liveBands = useMemo(() => bandsForPage(pageSetup, 1), [pageSetup]);
  const liveHeader = useMemo(
    () => resolveHeaderFooter(liveBands.header, liveHeaderFooterContext),
    [liveBands.header, liveHeaderFooterContext],
  );
  const liveFooter = useMemo(
    () => resolveHeaderFooter(liveBands.footer, liveHeaderFooterContext),
    [liveBands.footer, liveHeaderFooterContext],
  );
  const sheetPaddingStyle = `${pageSetup.marginsMm.top}mm ${pageSetup.marginsMm.right}mm ${pageSetup.marginsMm.bottom}mm ${pageSetup.marginsMm.left}mm`;
  const openCommentCount = useMemo(
    () => comments.filter((c) => !c.resolved).length,
    [comments],
  );
  const openChangeCount = useMemo(() => {
    const bodyCount = editor ? pendingChanges(editor.schema, editor.state.doc).length : 0;
    const bandCount = collectBandChanges(pageSetup).length;
    return bodyCount + bandCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, docSnapshot, pageSetup]);

  return {
    metrics,
    outline,
    pageDimensions,
    editorHtml,
    previewHtml,
    previewedDoc,
    previewPageSetup: previewedPageSetup,
    liveTotalPages,
    liveHeader,
    liveFooter,
    liveBands,
    sheetPaddingStyle,
    openCommentCount,
    openChangeCount,
  };
}

/** Everything the layout derives from the document, as the hook hands it over. */
export type DocumentPresentation = ReturnType<typeof useDocumentPresentation>;
