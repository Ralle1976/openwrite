import type { DocumentSource, TipTapNode } from '../types/document';
import { escapeHtml } from './htmlText';

const SAFE_SOURCE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Generate a safe deterministic-friendly unique ID for a document source. */
export function makeSourceId(indexHint = 1): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `src_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `src_${Date.now().toString(36)}_${indexHint}`;
}

/** Validate and normalize an optional external URL for a source entry. */
export function normalizeSourceUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

/** Sanitize a citation key (e.g. `knuth1984`, `smith_2025`) to compact safe characters. */
export function normalizeCitationKey(raw: unknown, author = '', year = ''): string {
  const candidate = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = candidate
    .replace(/^\[+|\]+$/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '')
    .slice(0, 32);
  if (cleaned) return cleaned;

  const lastName = author
    .trim()
    .split(/[\s,;]+/)[0]
    ?.replace(/[^A-Za-z0-9_-]+/g, '')
    .toLowerCase();
  const cleanYear = year.trim().replace(/[^0-9A-Za-z]+/g, '').slice(0, 8);
  const derived = `${lastName || 'src'}${cleanYear}`;
  return derived || 'ref';
}

/** Deduplicate a citation key against an existing source list. */
export function deduplicateCitationKey(key: string, existing: readonly DocumentSource[], ignoreId?: string): string {
  const base = normalizeCitationKey(key);
  const used = new Set(
    existing
      .filter((item) => item.id !== ignoreId)
      .map((item) => item.citationKey.toLowerCase()),
  );
  if (!used.has(base.toLowerCase())) return base;
  let suffix = 2;
  while (used.has(`${base}${suffix}`.toLowerCase())) suffix += 1;
  return `${base}${suffix}`;
}

/** Normalize one raw source record into a valid DocumentSource. */
export function normalizeSource(raw: unknown, fallbackIndex = 1): DocumentSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<DocumentSource>;
  const id =
    typeof candidate.id === 'string' && SAFE_SOURCE_ID.test(candidate.id)
      ? candidate.id
      : makeSourceId(fallbackIndex);
  const author = typeof candidate.author === 'string' ? candidate.author.trim() : '';
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  const year = typeof candidate.year === 'string' ? candidate.year.trim() : '';
  const publisher = typeof candidate.publisher === 'string' ? candidate.publisher.trim() : '';
  const url = normalizeSourceUrl(candidate.url);
  const citationKey = normalizeCitationKey(candidate.citationKey, author, year);
  return { id, citationKey, author, title, year, publisher, url };
}

/** Normalize a raw list of source records (from session storage, sidecar JSON, etc.). */
export function normalizeSources(raw: unknown): DocumentSource[] {
  if (!Array.isArray(raw)) return [];
  const result: DocumentSource[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const normalized = normalizeSource(raw[i], i + 1);
    if (!normalized) continue;
    let id = normalized.id;
    if (seenIds.has(id)) id = makeSourceId(i + 1);
    seenIds.add(id);
    const citationKey = deduplicateCitationKey(normalized.citationKey, result, id);
    result.push({ ...normalized, id, citationKey });
  }
  return result;
}

/** Create a starter source record with unique ID and unique citation key. */
export function createBlankSource(
  existing: readonly DocumentSource[],
  partial?: Partial<Omit<DocumentSource, 'id'>>,
): DocumentSource {
  const id = makeSourceId(existing.length + 1);
  const author = (partial?.author ?? '').trim();
  const title = (partial?.title ?? '').trim();
  const year = (partial?.year ?? '').trim();
  const publisher = (partial?.publisher ?? '').trim();
  const url = normalizeSourceUrl(partial?.url ?? '');
  const rawKey = partial?.citationKey?.trim() || `${author ? author.split(/[\s,;]+/)[0]?.toLowerCase() : 'source'}${year || existing.length + 1}`;
  const citationKey = deduplicateCitationKey(rawKey, existing, id);
  return { id, citationKey, author, title, year, publisher, url };
}

/** Find matching source by id first, then by case-insensitive citationKey. */
export function findSourceForCitation(
  sources: readonly DocumentSource[],
  sourceId?: unknown,
  citationKey?: unknown,
): DocumentSource | undefined {
  const idStr = typeof sourceId === 'string' ? sourceId : '';
  if (idStr) {
    const byId = sources.find((src) => src.id === idStr);
    if (byId) return byId;
  }
  const keyStr = typeof citationKey === 'string' ? citationKey.trim().toLowerCase() : '';
  if (keyStr) {
    return sources.find((src) => src.citationKey.toLowerCase() === keyStr);
  }
  return undefined;
}

/** Format inline citation token rendered inside prose and exports. */
export function formatInlineCitationText(citationKey: string, source?: DocumentSource): string {
  const key = (source?.citationKey || citationKey || 'ref').trim();
  return `[${key}]`;
}

/** Format a single source into a clean plain-text bibliography line (with leading [key]). */
export function formatBibliographyEntry(source: DocumentSource): string {
  const parts: string[] = [];
  const head = `[${source.citationKey}]`;
  const authorYear = [source.author, source.year ? `(${source.year})` : ''].filter(Boolean).join(' ').trim();
  if (authorYear) parts.push(`${authorYear}.`);
  if (source.title) parts.push(`${source.title.replace(/\.+$/, '')}.`);
  if (source.publisher) parts.push(`${source.publisher.replace(/\.+$/, '')}.`);
  if (source.url) parts.push(source.url);
  if (parts.length === 0) return `${head} Untitled source`;
  return `${head} ${parts.join(' ')}`;
}

/** Whether a TipTap document JSON already contains a live `bibliography` block. */
export function docHasBibliographyNode(doc: TipTapNode | null | undefined): boolean {
  if (!doc) return false;
  let found = false;
  const walk = (node: TipTapNode | null | undefined) => {
    if (!node || found) return;
    if (node.type === 'bibliography') {
      found = true;
      return;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(doc);
  return found;
}

/** Count how many times each source id / citationKey is referenced inline in the document. */
export function countCitationsInDoc(doc: TipTapNode | null | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  if (!doc) return counts;
  const walk = (node: TipTapNode | null | undefined) => {
    if (!node) return;
    if (node.type === 'citation') {
      const id = String(node.attrs?.sourceId ?? '').trim();
      const key = String(node.attrs?.citationKey ?? '').trim().toLowerCase();
      if (id) counts.set(`id:${id}`, (counts.get(`id:${id}`) ?? 0) + 1);
      if (key) counts.set(`key:${key}`, (counts.get(`key:${key}`) ?? 0) + 1);
      return;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(doc);
  return counts;
}

/** Render `<ol class="ow-bibliography-list">` HTML items from sources. */
export function renderBibliographyListHtml(
  sources: readonly DocumentSource[],
  emptyMessage = 'No bibliography sources recorded.',
): string {
  if (sources.length === 0) {
    return `<p class="ow-toc-empty" style="color:#525866;font-size:13px;">${escapeHtml(emptyMessage)}</p>`;
  }
  const items = sources
    .map((src) => {
      const formatted = escapeHtml(formatBibliographyEntry({ ...src, url: '' }));
      const safeUrl = normalizeSourceUrl(src.url);
      const urlHtml = safeUrl
        ? ` <a href="${escapeHtml(safeUrl)}" rel="noopener noreferrer">${escapeHtml(safeUrl)}</a>`
        : '';
      return `<li class="ow-bibliography-item">${formatted}${urlHtml}</li>`;
    })
    .join('\n');
  return `<ol class="ow-bibliography-list">\n${items}\n</ol>`;
}

/** Expand `<div data-ow-bibliography>` blocks in serialized HTML using live sources. */
export function resolveBibliographyInHtml(
  html: string,
  sources: readonly DocumentSource[],
  options: { defaultTitle?: string; emptyLabel?: string } = {},
): string {
  return html.replace(
    /<div\b([^>]*data-ow-bibliography(?:="")?[^>]*)>[\s\S]*?<\/div>/gi,
    (_full, attrs: string) => {
      const titleMatch = attrs.match(/data-bibliography-title="([^"]*)"/i);
      const bibTitle = titleMatch && titleMatch[1].trim()
        ? titleMatch[1]
        : (options.defaultTitle || 'Bibliography');
      return `<section class="ow-bibliography-block" data-ow-bibliography=""><h2 style="margin-top:0">${escapeHtml(bibTitle)}</h2>${renderBibliographyListHtml(sources, options.emptyLabel)}</section>`;
    },
  );
}
