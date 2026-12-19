export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface OutlineItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  index: number;
}

export interface DocumentMetrics {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  readingMinutes: number;
  estimatedPages: number;
  sentences?: number;
  speakingMinutes?: number;
  headings?: number;
  tables?: number;
  images?: number;
  footnotes?: number;
  signatures?: number;
  readabilityScore?: number | null;
}

export interface DocumentComment {
  id: string;
  author: string;
  text: string;
  quote: string;
  createdAt: string;
  resolved: boolean;
  /** The comment a reply answers; absent on top-level comments. */
  parentId?: string;
  /** The letters Word shows next to the author name, when the file carries them. */
  initials?: string;
}

export type CommentFilter = 'open' | 'resolved' | 'all';

export type PageSize = 'A4' | 'Letter' | 'A5';

export type PageOrientation = 'portrait' | 'landscape';

export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * One recorded change inside one half of a header or footer.
 *
 * The half keeps its template as one line and the change as a range in it: a
 * deletion keeps its text in the line, an insertion is text the line already
 * carries. The review resolves the change by its id.
 */
export interface BandRevision {
  /** What the change does: text put in, or text taken out but kept marked. */
  kind: 'insertion' | 'deletion';
  /** The id the review resolves the change by. */
  changeId: string;
  author: string;
  /** ISO timestamp of the change. */
  date: string;
  /** Where the change starts in the half's template. */
  start: number;
  /** Where it ends, behind the last character. */
  end: number;
}

/** The recorded changes of one band, by the half they sit in. */
export interface BandHalfRevisions {
  left?: BandRevision[];
  right?: BandRevision[];
}

export interface HeaderFooterConfig {
  enabled: boolean;
  left: string;
  right: string;
  /** The tracked changes the band carries, while the review has none resolved. */
  revisions?: BandHalfRevisions;
}

/**
 * The bands of the first page — the title page of a document may carry a head
 * and a foot of its own. A band that is left out here is the running band of
 * the document: only the bands the file names are bands of their own.
 */
export interface FirstPageBands {
  header?: HeaderFooterConfig;
  footer?: HeaderFooterConfig;
}

/**
 * The bands of the even pages — a document printed on both sides may carry a
 * head and a foot of its own on the back of a sheet. A band that is left out
 * here is the running band of the document: only the bands the file names are
 * bands of their own.
 */
export interface EvenPageBands {
  header?: HeaderFooterConfig;
  footer?: HeaderFooterConfig;
}

/** The bands of one kind of page: those of the first page or those of the even pages. */
export type OwnPageBands = FirstPageBands | EvenPageBands;

/** The set of bands a half belongs to: the running ones, those of the first page, or those of the even pages. */
export type BandVariant = 'running' | 'first' | 'even';

export interface PageColumns {
  count: 1 | 2 | 3;
  gapMm: number;
  divider: boolean;
}

export interface PageWatermark {
  text: string;
  angle: number;
  opacity: number;
  color: string;
}

export interface PageBorder {
  style: 'solid' | 'dashed' | 'dotted';
  widthPt: number;
  color: string;
  tint?: string;
}

export interface PageSetup {
  pageSize: PageSize;
  orientation: PageOrientation;
  marginsMm: PageMargins;
  header: HeaderFooterConfig;
  footer: HeaderFooterConfig;
  /** The bands of the first page, when the document has a title page of its own. */
  firstPage?: FirstPageBands;
  /** The bands of the even pages, when the document prints them differently. */
  evenPage?: EvenPageBands;
  /** Multi-column layout (1, 2, or 3 columns with gap and optional divider). */
  columns?: PageColumns;
  /** Page watermark (text, angle, opacity, color). */
  watermark?: PageWatermark;
  /** Page border and optional tint. */
  pageBorder?: PageBorder;
}

export interface DocumentSource {
  id: string;
  citationKey: string;
  author: string;
  title: string;
  year: string;
  publisher: string;
  url: string;
}

export interface OpenWriteSidecarDocument {
  version: '0.2' | '0.4' | '0.5';
  title: string;
  doc: TipTapNode;
  comments: DocumentComment[];
  pageSetup?: PageSetup;
  trackChanges?: {
    tracking: boolean;
    author: string;
  };
  sources?: DocumentSource[];
}

/** A stored document the editor could not read, with the value exactly as it was stored. */
export interface UnreadableDocument {
  value: unknown;
  /** No recovery copy could be kept, so editing stays locked. */
  locked: boolean;
}

export type EditorMode = 'write' | 'preview';

export type SignatureMode = 'draw' | 'upload' | 'typed';

export type SignatureStatus = 'signed' | 'approved' | 'pending';

export interface SignatureBlockAttributes {
  /** Sanitized transparent PNG data URI (`data:image/png;base64,...`). */
  src: string;
  signerName: string;
  signerRole: string;
  signedDate: string;
  signedPlace: string;
  status: SignatureStatus;
  captureMode: SignatureMode;
  /** Display width as percentage of content column (15..100). */
  width: number;
  /** Optional ink hex color (`#rrggbb`) used for drawn/typed capture. */
  inkColor?: string;
  /** Optional font style key used for typed capture. */
  fontStyle?: string;
  /** Optional sanitized SVG path data for vector stroke rendering. */
  svgPath?: string;
  /** Deterministic verification digest preview over the signature payload. */
  verificationDigestPreview?: string;
}
