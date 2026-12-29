import type { DocumentComment, DocumentSource, TipTapMark, TipTapNode } from '../types/document';
import { deCore } from '../i18n/de.core';
import { enCore } from '../i18n/en.core';
import type { Locale } from '../i18n/types';
import { dropOrphanReplies } from './commentThreads';
import { sanitizeHtmlUrl } from './htmlSanitizer';
import { clampImageWidthPercent, readAltText } from './imageAttrs';
import { isSafeSignaturePngDataUrl } from './signatureBlock';
import { normalizeSources } from './sources';

/**
 * Margin-note ids end up inside CSS selectors (`mark[data-comment-id="..."]`),
 * so they are restricted to a conservative character set.
 */
const SAFE_COMMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Whether a margin-note id is safe to interpolate into a selector. */
export function isSafeCommentId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_COMMENT_ID.test(id);
}

/**
 * Normalize margin notes from an imported `.openwrite.json` sidecar. Entries
 * without a usable id are dropped — such an id would later throw an uncaught
 * `SyntaxError` when interpolated into a `querySelector` call.
 */
export function sanitizeImportedComments(raw: unknown): DocumentComment[] {
  if (!Array.isArray(raw)) return [];

  const comments: DocumentComment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<DocumentComment>;
    if (!isSafeCommentId(candidate.id)) continue;

    comments.push({
      id: candidate.id,
      author: typeof candidate.author === 'string' ? candidate.author : '',
      text: typeof candidate.text === 'string' ? candidate.text : '',
      quote: typeof candidate.quote === 'string' ? candidate.quote : '',
      createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '',
      resolved: candidate.resolved === true,
      ...(isSafeCommentId(candidate.parentId) ? { parentId: candidate.parentId } : {}),
      ...(typeof candidate.initials === 'string' ? { initials: candidate.initials } : {}),
    });
  }

  return dropOrphanReplies(comments);
}

/** Normalize bibliography source records from an imported `.openwrite.json` sidecar. */
export function sanitizeImportedSources(raw: unknown): DocumentSource[] {
  return normalizeSources(raw);
}

/**
 * Shape-level check for the document payload of an imported sidecar. The node
 * structure itself is validated against the editor schema by the caller, since
 * only the editor knows which node types it supports.
 */
export function isImportableSidecarDoc(doc: unknown): doc is { type: 'doc'; content?: unknown[] } {
  if (!doc || typeof doc !== 'object') return false;
  const candidate = doc as { type?: unknown; content?: unknown };
  if (candidate.type !== 'doc') return false;
  if (candidate.content === undefined) return true;
  return Array.isArray(candidate.content);
}

/** Containers whose ProseMirror schema requires at least one block child (`block+`). */
const BLOCK_REQUIRED_CONTAINERS = new Set([
  'doc',
  'blockquote',
  'listItem',
  'taskItem',
  'tableCell',
  'tableHeader',
  'footnote',
]);

export const MAX_SIDECAR_DOC_DEPTH = 64;

export const SIDECAR_DEPTH_ERROR = 'Document too deeply nested';

/** Thrown when a sidecar JSON tree exceeds `MAX_SIDECAR_DOC_DEPTH`. */
export class SidecarDepthError extends RangeError {
  constructor() {
    super(SIDECAR_DEPTH_ERROR);
    this.name = 'SidecarDepthError';
  }
}

const LOCALE_KEY = 'openwrite:locale';

function resolveActiveLocale(locale?: Locale): Locale {
  if (locale === 'de' || locale === 'en') return locale;
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LOCALE_KEY);
    if (stored === 'de' || stored === 'en') return stored;
    return 'en';
  } catch {
    return typeof document !== 'undefined' && document.documentElement.lang === 'de' ? 'de' : 'en';
  }
}

/** Localized placeholder text for an image dropped because of an unsafe/unsupported source. */
export function getBlockedImagePlaceholder(locale?: Locale): string {
  return resolveActiveLocale(locale) === 'de'
    ? deCore['image.blockedPlaceholder']
    : enCore['image.blockedPlaceholder'];
}

/** Allocation-free check whether a TipTap JSON tree exceeds `maxDepth`. */
export function exceedsSidecarDocDepth(
  doc: TipTapNode,
  maxDepth: number = MAX_SIDECAR_DOC_DEPTH,
): boolean {
  const walk = (node: TipTapNode, depth: number): boolean => {
    if (depth > maxDepth) return true;
    if (!node || typeof node !== 'object' || !Array.isArray(node.content)) return false;
    for (const child of node.content) {
      if (walk(child, depth + 1)) return true;
    }
    return false;
  };
  return walk(doc, 0);
}

function readStringAttr(attrs: Record<string, unknown> | undefined, key: string): string {
  const value = attrs?.[key];
  return typeof value === 'string' ? value : '';
}

function filterPrimitiveAttrs(
  attrs: Record<string, unknown> | undefined,
): Record<string, string | number> {
  const clean: Record<string, string | number> = {};
  if (!attrs || typeof attrs !== 'object') return clean;
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === 'string' || typeof value === 'number') {
      clean[key] = value;
    }
  }
  return clean;
}

function filterScalarAttrs(
  attrs: Record<string, unknown>,
): Record<string, string | number | boolean | null> {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      clean[key] = value;
    }
  }
  return clean;
}

/** Visible placeholder text for an image whose src is empty or blocked, preserving alt and caption. */
export function formatBlockedImagePlaceholderText(
  attrs: Record<string, unknown> | undefined,
  locale?: Locale,
): string {
  const base = getBlockedImagePlaceholder(locale);
  const alt = readAltText(attrs?.alt).trim();
  const caption = readStringAttr(attrs, 'caption').trim();
  if (alt && caption && alt !== caption) {
    return `[${base} — ${alt}] ${caption}`;
  }
  if (caption) {
    return `[${base}] ${caption}`;
  }
  if (alt) {
    return `[${base}: ${alt}]`;
  }
  return `[${base}]`;
}

function buildRemovedImagePlaceholder(
  attrs: Record<string, unknown> | undefined,
  locale?: Locale,
): TipTapNode {
  return {
    type: 'paragraph',
    content: [{ type: 'text', text: formatBlockedImagePlaceholderText(attrs, locale) }],
  };
}

function sanitizeSidecarMarks(marks: TipTapMark[]): TipTapMark[] {
  const clean: TipTapMark[] = [];
  for (const mark of marks) {
    if (!mark || typeof mark !== 'object') continue;
    if (mark.type === 'link') {
      const rawHref = mark.attrs?.href;
      if (typeof rawHref !== 'string') continue;
      const safeHref = sanitizeHtmlUrl(rawHref, false);
      if (!safeHref) continue;
      const safeAttrs = filterPrimitiveAttrs(mark.attrs);
      safeAttrs.href = safeHref;
      clean.push({
        ...mark,
        attrs: safeAttrs,
      });
      continue;
    }
    if (mark.type === 'comment') {
      if (!isSafeCommentId(mark.attrs?.commentId)) continue;
    }
    if (mark.type === 'textStyle' && mark.attrs && typeof mark.attrs === 'object') {
      clean.push({ ...mark, attrs: filterScalarAttrs(mark.attrs) });
      continue;
    }
    clean.push(mark);
  }
  return clean;
}

function sanitizeSidecarNode(
  node: TipTapNode,
  depth: number,
  locale?: Locale,
): TipTapNode | null {
  if (depth > MAX_SIDECAR_DOC_DEPTH) {
    throw new SidecarDepthError();
  }
  if (!node || typeof node !== 'object') return null;

  if (node.type === 'image') {
    const rawSrc = node.attrs?.src;
    const safeSrc = typeof rawSrc === 'string' ? sanitizeHtmlUrl(rawSrc, true) : '';
    if (!safeSrc) {
      // The placeholder puts its text one level below the image it stands in for;
      // at the depth cap that level is beyond what the save guards let through.
      return depth < MAX_SIDECAR_DOC_DEPTH
        ? buildRemovedImagePlaceholder(node.attrs, locale)
        : null;
    }
    const safeAttrs = filterPrimitiveAttrs(node.attrs);
    if ('width' in safeAttrs) {
      safeAttrs.width = clampImageWidthPercent(safeAttrs.width);
    }
    safeAttrs.src = safeSrc;
    const savedAlt = node.attrs?.alt;
    if (typeof savedAlt === 'number' || typeof savedAlt === 'boolean') {
      // A session saved while the default parser read `alt="2024"` as a number keeps its alt.
      safeAttrs.alt = String(savedAlt);
    }
    return {
      ...node,
      attrs: safeAttrs,
    };
  }

  let nextAttrs = node.attrs;
  if (
    (node.type === 'paragraph' || node.type === 'heading') &&
    nextAttrs &&
    typeof nextAttrs === 'object'
  ) {
    nextAttrs = filterScalarAttrs(nextAttrs);
  }
  if (node.type === 'signatureBlock' && nextAttrs && typeof nextAttrs === 'object') {
    const rawSrc = nextAttrs.src;
    if (rawSrc !== undefined && rawSrc !== '' && !isSafeSignaturePngDataUrl(rawSrc)) {
      nextAttrs = { ...nextAttrs, src: '' };
    }
  }

  let nextMarks: TipTapMark[] | undefined;
  if (Array.isArray(node.marks)) {
    const sanitizedMarks = sanitizeSidecarMarks(node.marks);
    if (sanitizedMarks.length > 0) nextMarks = sanitizedMarks;
  }

  let nextContent: TipTapNode[] | undefined;
  if (Array.isArray(node.content)) {
    const sanitizedChildren: TipTapNode[] = [];
    for (const child of node.content) {
      const cleanChild = sanitizeSidecarNode(child, depth + 1, locale);
      if (cleanChild) sanitizedChildren.push(cleanChild);
    }
    if (
      sanitizedChildren.length === 0 &&
      node.content.length > 0 &&
      BLOCK_REQUIRED_CONTAINERS.has(node.type)
    ) {
      sanitizedChildren.push({ type: 'paragraph' });
    }
    nextContent = sanitizedChildren;
  }

  const result: TipTapNode = { ...node };
  if (nextAttrs !== undefined) result.attrs = nextAttrs;
  if (Array.isArray(node.marks)) {
    if (nextMarks) result.marks = nextMarks;
    else delete result.marks;
  }
  if (nextContent !== undefined) result.content = nextContent;
  return result;
}

/**
 * Walk a TipTap JSON document and strip unsafe URL schemes from `link` marks
 * (`href`), `image` nodes (`src`), and `signatureBlock` nodes (`src`), as well
 * as selector-unsafe `comment` mark IDs.
 */
export function sanitizeSidecarDoc(doc: TipTapNode, locale?: Locale): TipTapNode {
  return sanitizeSidecarNode(doc, 0, locale) ?? { type: 'doc', content: [{ type: 'paragraph' }] };
}
