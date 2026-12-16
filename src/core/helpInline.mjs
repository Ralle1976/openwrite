/**
 * The inline markup of the help texts. Backticks in a text of the registry
 * mark a span the reader meets in the interface or types on the keyboard: a
 * label, a file name, a pattern or a key combination. The help center, the
 * offline help pages and the captions of the walkthroughs read one text and
 * each shows a span its own way, so a literal backtick never reaches a page.
 */

/** The keys a combination may name, in the spelling of the registry. */
const KEY =
  /^(?:Ctrl|Control|Alt|AltGr|Shift|Meta|Cmd|Command|Esc|Escape|Enter|Return|Tab|Space|F\d{1,2}|[A-Z0-9])$/;

/** Whether a span names keys to type, such as `Ctrl + F`, `Esc` or `F7`. */
export function isKeys(span) {
  return span.split(/\s*\+\s*/).every((part) => KEY.test(part));
}

/**
 * A help text in its parts, in order: the text between the spans, a span, and
 * a span that names keys to type.
 *
 * shortcut: a backtick without a partner stays in the text; the proof of the
 * help center fails on any backtick that reaches the page.
 */
export function inlineSpans(text) {
  return text
    .split(/(`[^`]+`)/g)
    .filter((part) => part !== '')
    .map((part) => {
      if (!part.startsWith('`')) return { kind: 'text', text: part };
      const span = part.slice(1, -1);
      return { kind: isKeys(span) ? 'keys' : 'code', text: span };
    });
}
