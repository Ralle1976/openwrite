import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import { buildPrintPageCss } from './exportHelpers';
import { collectFootnoteReferenceIds } from './footnotes';
import { decodeHtmlEntities, sanitizeImportedHtml } from './htmlSanitizer';
import { normalizePageSetup } from './pageSetup';
import { serializeBlockHtmlWithNotes } from './htmlSerializer';
import { escapeHtml } from './htmlText';
import {
  docHasBibliographyNode,
  renderBibliographyListHtml,
  resolveBibliographyInHtml,
} from './sources';
import { resolveTocInHtml } from './toc';

// The text, URL and block helpers live in their own modules; the codec stays
// the one import for everything that reads or writes document HTML.
export { decodeHtmlEntities, sanitizeHtmlUrl, sanitizeImportedHtml } from './htmlSanitizer';
export { escapeHtml };

const STANDALONE_HTML_CSS = `
:root { color-scheme: light; }
body {
  margin: 0;
  padding: 40px 20px 64px;
  background: #FAF9F6;
  color: #1C1917;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  font-size: 16px;
  line-height: 1.65;
  text-rendering: optimizeLegibility;
}
main.ow-document {
  max-width: 720px;
  margin: 0 auto;
  background: #FFFFFF;
  border: 1px solid #E4E0D8;
  border-radius: 2px;
  padding: 56px 64px;
  box-shadow: 0 1px 4px rgba(28, 25, 23, 0.06);
}
h1, h2, h3, h4 {
  font-family: 'Georgia', 'Cambria', serif;
  color: #1C1917;
  letter-spacing: -0.02em;
  line-height: 1.25;
}
h1 { font-size: 1.95rem; margin: 0 0 0.5em; }
h2 { font-size: 1.38rem; margin: 1.5em 0 0.5em; padding-bottom: 4px; border-bottom: 1px solid #E4E0D8; }
h3 { font-size: 1.12rem; margin: 1.25em 0 0.4em; }
p { margin: 0 0 0.85em; }
a { color: #1F5E4B; text-decoration: underline; text-underline-offset: 2px; }
blockquote {
  margin: 1.1em 0;
  padding: 8px 16px;
  border-left: 3px solid #1F5E4B;
  background: rgba(243, 241, 236, 0.45);
  color: #57534E;
  font-style: italic;
}
code {
  font-family: 'Cascadia Code', 'Consolas', monospace;
  font-size: 0.88em;
  background: #F3F1EC;
  border: 1px solid #E4E0D8;
  border-radius: 3px;
  padding: 1px 4px;
}
pre {
  font-family: 'Cascadia Code', 'Consolas', monospace;
  font-size: 0.86rem;
  line-height: 1.5;
  background: #F3F1EC;
  border: 1px solid #E4E0D8;
  border-radius: 4px;
  padding: 12px 14px;
  overflow-x: auto;
}
pre code { background: transparent; border: none; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 1.1em 0; font-variant-numeric: tabular-nums; }
th, td { border: 1px solid #D4CFC7; padding: 7px 10px; text-align: left; font-size: 14px; vertical-align: top; }
th { background: #F3F1EC; font-weight: 600; }
ul[data-type="taskList"] { list-style: none; padding-left: 0; }
ul[data-type="taskList"] li { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
hr { border: none; border-top: 1px solid #E4E0D8; margin: 1.6em 0; }
.ow-page-break { break-after: page; page-break-after: always; height: 0; margin: 0; padding: 0; }
figure { margin: 1.2em 0; text-align: center; }
figcaption { margin-top: 6px; font-size: 12.5px; color: #6B655E; }
.ow-margin-notes { margin-top: 2.2em; padding-top: 1.2em; border-top: 1px solid #E4E0D8; }
.ow-citation-chip { display: inline-block; padding: 0 4px; border-radius: 3px; background: #EAF2EF; color: #1F5E4B; font-weight: 600; font-size: 0.88em; }
.ow-bibliography-block, .ow-bibliography-section { margin-top: 2em; padding: 14px 16px; border: 1px solid #D8DEE6; border-radius: 6px; background: #FAFBFD; }
.ow-bibliography-list { margin: 8px 0 0; padding-left: 20px; }
.ow-bibliography-list li { margin-bottom: 6px; font-size: 13.5px; line-height: 1.5; }
.ow-signature-block { margin: 14px 0; }
.ow-signature-card { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid #D5DBE4; border-radius: 6px; background: #FAFBFD; }
.ow-signature-media, .ow-signature-visual { padding-bottom: 6px; border-bottom: 1px solid #BCC5D3; }
.ow-signature-img { display: block; max-width: 100%; max-height: 88px; height: auto; }
.ow-signature-placeholder, .ow-signature-empty { min-height: 40px; padding-bottom: 6px; border-bottom: 1px dashed #BCC5D3; color: #525866; font-size: 12px; font-style: italic; }
.ow-signature-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 12.5px; }
.ow-signature-badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #EAF3EF; color: #1F5E4B; }
.ow-signature-badge--approved { background: #EEF2FF; color: #1D4ED8; }
.ow-signature-badge--pending { background: #FEF3C7; color: #A14908; }
.ow-signature-name, .ow-signature-signer { font-weight: 600; color: #1C1917; }
.ow-signature-role, .ow-signature-place-date, .ow-signature-place, .ow-signature-date { color: #525866; font-size: 12px; }
@media print {
  body { background: #FFFFFF; padding: 0; }
  main.ow-document { border: none; box-shadow: none; padding: 18mm 20mm; max-width: none; }
}
`.trim();

/** Export a TipTap JSON document as a self-contained, editorial HTML5 file. */
export function jsonToStandaloneHtml(
  title: string,
  doc: TipTapNode,
  options?: { comments?: DocumentComment[]; pageSetup?: PageSetup; sources?: DocumentSource[] },
): string {
  const safeTitle = escapeHtml(title.trim() || 'Untitled Document');
  const sources = options?.sources ?? [];
  const footnoteNumbers = new Map<string, number>();
  let fnSeq = 0;
  for (const id of collectFootnoteReferenceIds(doc)) {
    if (!footnoteNumbers.has(id)) {
      fnSeq += 1;
      footnoteNumbers.set(id, fnSeq);
    }
  }
  const rawBodyBlocks = (doc.content ?? [])
    .map((block) => serializeBlockHtmlWithNotes(block, footnoteNumbers))
    .filter(Boolean)
    .join('\n');
  const setup = normalizePageSetup(options?.pageSetup);
  const bodyBlocks = resolveBibliographyInHtml(resolveTocInHtml(rawBodyBlocks, doc, setup), sources);

  let bibliographySection = '';
  if (sources.length > 0 && !docHasBibliographyNode(doc)) {
    bibliographySection = `\n<section class="ow-bibliography-section">\n<h2>Bibliography</h2>\n${renderBibliographyListHtml(sources)}\n</section>`;
  }

  let notesHtml = '';
  const comments = options?.comments ?? [];
  if (comments.length > 0) {
    const items = comments
      .map((c) => {
        const status = c.resolved ? 'Resolved' : 'Open';
        const quote = c.quote ? ` — <em>"${escapeHtml(c.quote)}"</em>` : '';
        return `<li><strong>[${status}] ${escapeHtml(c.author)}</strong>${quote}: ${escapeHtml(c.text)}</li>`;
      })
      .join('\n');
    notesHtml = `\n<section class="ow-margin-notes">\n<h2>Margin Notes</h2>\n<ul>\n${items}\n</ul>\n</section>`;
  }

  const pageCss = options?.pageSetup ? `\n${buildPrintPageCss(setup)}` : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="OpenWrite">
<title>${safeTitle}</title>
<style>
${STANDALONE_HTML_CSS}${pageCss}
</style>
</head>
<body>
<main class="ow-document">
${bodyBlocks}${bibliographySection}${notesHtml}
</main>
</body>
</html>
`;
}

/** Import an HTML document/fragment into TipTap-ready HTML and an inferred title. */
export function importHtmlDocument(
  rawHtml: string,
  filename?: string,
): { html: string; title: string } {
  const titleTagMatch = rawHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const titleTag = titleTagMatch
    ? decodeHtmlEntities(titleTagMatch[1].replace(/<[^>]+>/g, '')).trim()
    : '';
  const sanitized = sanitizeImportedHtml(rawHtml);
  const h1Match = sanitized.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const h1Title = h1Match
    ? decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, '')).trim()
    : '';
  const fileTitle = filename ? filename.replace(/\.(html?|xhtml)$/i, '').trim() : '';

  return {
    html: sanitized,
    title: titleTag || h1Title || fileTitle || 'Untitled Document',
  };
}
