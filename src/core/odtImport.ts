import { prepareOdtArchive } from './odtArchive';
import type { DocumentComment, PageSetup } from '../types/document';
import { escapeHtml, sanitizeImportedHtml } from './htmlCodec';
import { PAGE_BREAK_HTML } from './pageBreakMarker';
import { styleLayoutCss } from './odtStyleMap';
import type { PageSetupLoss } from './importPageSetup';
import { renderOdtList, renderOdtTable, type OdtBlockContext } from './odtBodyBlocks';
import { extractXmlText, type XmlNode } from './odtXml';
import {
  captionAfter,
  hasNonFrameText,
  pictureAlign,
  pictureFrame,
  pictureHtml,
  pictureWidthPercent,
  resolveOdtFrameImage,
  textWidthMm,
} from './odtImages';
import { markAttributesHtml, splitParagraphAtDeletionMarkers, takeBoundaryPair } from './odtTrackedChanges';
import { applyOdtComments } from './odtCommentsImport';
import { createOdtInlineRenderer } from './odtImport/inlineRenderer';
import { restoreOdtSignatureSection } from './signatureRoundTrip';

export interface OdtImportResult {
  html: string;
  title: string;
  warnings: string[];
  /** The comments whose annotations paired in the body, ready for the store. */
  comments: DocumentComment[];
  pageSetup?: PageSetup;
  /** The parts of the file that OpenWrite could not join with the body. */
  losses: PageSetupLoss[];
}

/** Import an OpenDocument Text (.odt) ArrayBuffer into TipTap-ready HTML and metadata. */
export async function importOdtBuffer(
  arrayBuffer: ArrayBuffer,
  filename?: string,
): Promise<OdtImportResult> {
  const warnings: string[] = [];
  const {
    officeText,
    docTitle,
    pageSetup,
    losses,
    styleMap,
    listKinds,
    cellStyles,
    resolveImageDataUri,
    changeRegions,
  } = await prepareOdtArchive(arrayBuffer, warnings);
  const { renderInline, state } = createOdtInlineRenderer(styleMap, resolveImageDataUri, changeRegions);

  /** Inline style attribute of a paragraph, empty when the style carries no layout. */
  const paragraphStyleAttr = (node: XmlNode): string => {
    const style = styleMap.get(node.attrs['text:style-name'] ?? '');
    const css = styleLayoutCss(style);
    const roleAttr =
      node.tag === 'text:p' && (style?.styleRole === 'title' || style?.styleRole === 'subtitle')
        ? ` data-style="${style.styleRole}"`
        : '';
    return `${roleAttr}${css ? ` style="${css}"` : ''}`;
  };

  const contentWidth = textWidthMm(pageSetup);
  const ctx: OdtBlockContext = {
    styleMap,
    listKinds,
    cellStyles,
    renderInline,
    paragraphStyleAttr,
    resolveImageDataUri,
    contentWidthMm: contentWidth,
  };

  const htmlBlocks: string[] = [];
  let quoteBuffer: string[] = [];
  let codeBuffer: string[] = [];

  const flushQuote = () => {
    if (quoteBuffer.length > 0) {
      htmlBlocks.push(`<blockquote>${quoteBuffer.join('')}</blockquote>`);
      quoteBuffer = [];
    }
  };

  const flushCode = () => {
    if (codeBuffer.length > 0) {
      htmlBlocks.push(`<pre><code>${codeBuffer.join('\n')}</code></pre>`);
      codeBuffer = [];
    }
  };

  const bodyChildren = officeText.children;
  // The caption of a picture is written into the paragraph under it.
  let skippedCaption = -1;
  // The closing marker of a boundary pair waits for the paragraph behind it.
  let pendingBoundaryEndId: string | null = null;

  for (const [index, child] of bodyChildren.entries()) {
    if (typeof child === 'string') continue;
    if (index === skippedCaption) continue;
    // The regions of the tracked changes are not body content.
    if (child.tag === 'text:tracked-changes') continue;
    if (child.tag === 'text:h') {
      flushQuote();
      flushCode();
      const level = Math.min(6, Math.max(1, Number(child.attrs['text:outline-level'] ?? 1)));
      const headingStyle = styleMap.get(child.attrs['text:style-name'] ?? '');
      if (headingStyle?.pageBreakBefore) htmlBlocks.push(PAGE_BREAK_HTML);
      // The closing marker of the break before this heading waits here.
      let inlineChildren = child.children;
      const first = inlineChildren[0];
      if (
        pendingBoundaryEndId !== null &&
        typeof first === 'object' &&
        first.tag === 'text:change-end' &&
        String(first.attrs['text:change-id'] ?? '') === pendingBoundaryEndId
      ) {
        inlineChildren = inlineChildren.slice(1);
        pendingBoundaryEndId = null;
      }
      // The break behind this heading is a tracked change; its mark rides on
      // this heading the way it rides on a paragraph.
      let nextIndex = index + 1;
      let next: XmlNode | string | undefined = bodyChildren[nextIndex];
      while (next !== undefined && typeof next === 'string') {
        nextIndex += 1;
        next = bodyChildren[nextIndex];
      }
      const mark = takeBoundaryPair(child, typeof next === 'object' ? next : undefined, changeRegions);
      if (mark) {
        pendingBoundaryEndId = mark.changeId;
        inlineChildren = inlineChildren.slice(0, -1);
      }
      const inner = await renderInline(inlineChildren);
      htmlBlocks.push(
        `<h${level}${paragraphStyleAttr(child)}${mark ? markAttributesHtml(mark) : ''}>${inner}</h${level}>`,
      );
      continue;
    }

    if (child.tag === 'text:p') {
      const styleName = child.attrs['text:style-name'] ?? '';
      const style = styleMap.get(styleName);
      const plainText = extractXmlText(child);

      const frame = pictureFrame(child);
      if (frame && !hasNonFrameText(child)) {
        // A picture stands in a frame; the caption follows it in a paragraph
        // of its own.
        const resolved = await resolveOdtFrameImage(frame, resolveImageDataUri);
        if (resolved) {
          flushQuote();
          flushCode();
          const align = pictureAlign(style?.textAlign);
          const widthPct = pictureWidthPercent(frame, contentWidth);
          const caption = captionAfter(bodyChildren, index);
          if (resolved.dataUri) {
            htmlBlocks.push(pictureHtml(resolved.dataUri, resolved.alt, widthPct, align, caption.text));
          } else {
            htmlBlocks.push(`<p${paragraphStyleAttr(child)}>${escapeHtml(resolved.alt || resolved.href)}</p>`);
          }
          if (caption.text) skippedCaption = caption.index;
          continue;
        }
      }

      if (style?.pageBreakBefore) {
        flushQuote();
        flushCode();
        if (!plainText.trim()) {
          htmlBlocks.push(PAGE_BREAK_HTML);
          continue;
        }
        htmlBlocks.push(PAGE_BREAK_HTML);
      }

      if (style?.hr && !plainText.trim()) {
        flushQuote();
        flushCode();
        htmlBlocks.push('<hr>');
        continue;
      }

      if (style?.code) {
        flushQuote();
        codeBuffer.push(escapeHtml(plainText));
        continue;
      }

      if (style?.quote) {
        flushCode();
        quoteBuffer.push(`<p${paragraphStyleAttr(child)}>${await renderInline(child.children)}</p>`);
        continue;
      }

      flushQuote();
      flushCode();
      // The closing marker of the break before this paragraph waits here.
      let inlineChildren = child.children;
      const first = inlineChildren[0];
      if (
        pendingBoundaryEndId !== null &&
        typeof first === 'object' &&
        first.tag === 'text:change-end' &&
        String(first.attrs['text:change-id'] ?? '') === pendingBoundaryEndId
      ) {
        inlineChildren = inlineChildren.slice(1);
        pendingBoundaryEndId = null;
      }
      // A deleted break in the merged form LibreOffice writes: every marker
      // tears one break off the end of the left side.
      const segments = splitParagraphAtDeletionMarkers(
        { ...child, children: inlineChildren },
        changeRegions,
      );
      if (segments) {
        const styleAttr = paragraphStyleAttr(child);
        for (const segment of segments) {
          const segmentInner = await renderInline(segment.children);
          const segmentMark = segment.mark ? markAttributesHtml(segment.mark) : '';
          htmlBlocks.push(`<p${styleAttr}${segmentMark}>${segmentInner || '<br>'}</p>`);
        }
        continue;
      }
      // The break behind this paragraph is a tracked change; its mark rides
      // on this paragraph. A caption keeps its emphasis and carries no mark.
      let nextIndex = index + 1;
      let next: XmlNode | string | undefined = bodyChildren[nextIndex];
      while (next !== undefined && typeof next === 'string') {
        nextIndex += 1;
        next = bodyChildren[nextIndex];
      }
      const mark = styleName.startsWith('P_caption')
        ? null
        : takeBoundaryPair(child, typeof next === 'object' ? next : undefined, changeRegions);
      if (mark) {
        pendingBoundaryEndId = mark.changeId;
        inlineChildren = inlineChildren.slice(0, -1);
      }
      const inner = await renderInline(inlineChildren);
      if (styleName.startsWith('P_caption')) {
        htmlBlocks.push(`<p${paragraphStyleAttr(child)}><em>${inner}</em></p>`);
      } else {
        htmlBlocks.push(
          `<p${paragraphStyleAttr(child)}${mark ? markAttributesHtml(mark) : ''}>${inner || '<br>'}</p>`,
        );
      }
      continue;
    }

    flushQuote();
    flushCode();

    if (child.tag === 'text:list') {
      htmlBlocks.push(await renderOdtList(child, ctx));
    } else if (child.tag === 'table:table') {
      htmlBlocks.push(await renderOdtTable(child, ctx));
    } else if (child.tag === 'text:section') {
      const signatureHtml = await restoreOdtSignatureSection(child, resolveImageDataUri);
      if (signatureHtml) {
        htmlBlocks.push(signatureHtml);
      } else {
        // Unwrap sections by extracting inner paragraphs/headings
        for (const secChild of child.children) {
          if (typeof secChild !== 'string' && (secChild.tag === 'text:p' || secChild.tag === 'text:h')) {
            const inner = await renderInline(secChild.children);
            htmlBlocks.push(secChild.tag === 'text:h' ? `<h2>${inner}</h2>` : `<p>${inner}</p>`);
          }
        }
      }
    }
  }

  flushQuote();
  flushCode();

  // The notes the body references join as the trailing section the editor
  // keeps, in the order their references appeared.
  if (state.collectedNotes.length > 0) {
    const entries = state.collectedNotes
      .map(
        (note) =>
          `<div class="ow-footnote" data-footnote-id="${note.id}" data-footnote-kind="${note.kind}">${note.blocks.join('') || '<p></p>'}</div>`,
      )
      .join('');
    htmlBlocks.push(`<div class="ow-footnotes" data-ow-footnotes="true">${entries}</div>`);
  }

  // The comments join with their marks in the body: an annotation whose end
  // never arrives keeps nothing the editor would have to anchor.
  const annotated = applyOdtComments(htmlBlocks.join('\n'), state.collectedAnnotations);
  const sanitizedHtml = sanitizeImportedHtml(annotated.html);
  const fileTitle = filename ? filename.replace(/\.odt$/i, '').trim() : '';
  const h1Match = sanitizedHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Title = h1Match ? h1Match[1].replace(/<[^>]+>/g, '').trim() : '';

  return {
    html: sanitizedHtml,
    title: docTitle || h1Title || fileTitle || 'Untitled Document',
    warnings,
    comments: annotated.comments,
    pageSetup,
    losses,
  };
}
