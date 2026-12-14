import type { HeaderFooterConfig, PageSetup } from '../../types/document';
import { bandsOfVariant } from '../pageSetup';
import { buildHeaderFooterOdt, buildHeaderFooterTrackedOdt } from '../odtHeaderFooter';
import { resolveHeaderFooterSegments, type HeaderFooterContext } from '../headerFooterTemplate';

/**
 * The band that the first page or the even pages carry as their own, as it
 * goes onto the master page; empty when the page shares the running band.
 *
 * A band that is switched off is hidden (`style:display="false"`): the page
 * shows nothing there, as in the document. OpenDocument names the bands of
 * the left pages: the even pages of a document.
 */
/**
 * The paragraph of a band, marked when the band carries changes, resolved
 * when not. Returns an empty string when the band carries no content.
 */
export function bandParagraphXml(
  config: HeaderFooterConfig,
  ctx: HeaderFooterContext,
  styleName: string,
): string {
  if (config.enabled && (config.revisions?.left || config.revisions?.right)) {
    const tracked = buildHeaderFooterTrackedOdt(config, ctx, styleName);
    if (tracked) return tracked;
  }
  const segments = resolveHeaderFooterSegments(config, ctx);
  return segments ? buildHeaderFooterOdt(segments, styleName) : '';
}

export function ownBandXml(
  setup: PageSetup,
  variant: 'first' | 'even',
  band: 'header' | 'footer',
  ctx: HeaderFooterContext,
): string {
  const config = bandsOfVariant(setup, variant)[band];
  if (!config) return '';
  const element = `style:${band}-${variant === 'first' ? 'first' : 'left'}`;
  const styleName = band === 'header' ? 'Header' : 'Footer';
  const inner = bandParagraphXml(config, ctx, styleName);
  if (!inner) {
    // LibreOffice reads a self-closing hidden `style:footer-first` as the end
    // of every footer of the page and drops the running foot as well; the
    // empty paragraph keeps the band an element it can carry.
    return `<${element} style:display="false"><text:p text:style-name="${styleName}"/></${element}>`;
  }
  return `<${element}>${inner}</${element}>`;
}
