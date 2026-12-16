/**
 * The types of src/core/helpInline.mjs.
 *
 * The module runs as plain node in the generators, so it carries no types of
 * its own; this file gives the type check and the tests something to read.
 */
export type InlineSpan =
  { kind: 'text'; text: string } | { kind: 'code'; text: string } | { kind: 'keys'; text: string };

/** Whether a span names keys to type, such as `Ctrl + F`, `Esc` or `F7`. */
export declare function isKeys(span: string): boolean;
/** A help text in its parts, in order. */
export declare function inlineSpans(text: string): InlineSpan[];
