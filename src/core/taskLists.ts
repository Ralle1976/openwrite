/**
 * Convert GFM-style `<li><input type="checkbox">` markup into TipTap task list nodes.
 *
 * Uses a single linear-time stack walk over list tags (`<ul>`, `</ul>`, `<ol>`,
 * `</ol>`) and task-item prefixes (`<li>...<input type="checkbox">`) so nested
 * task lists, mixed bullet/task nesting, and pathological unclosed `<ul>` runs
 * are paired inner-to-outer without regex backtracking or unconverted inner `<ul>`s.
 */

interface SliceEdit {
  start: number;
  end: number;
  replacement: string;
}

interface ListFrame {
  kind: 'ul' | 'ol';
  bareUl: boolean;
  openStart: number;
  openEnd: number;
  taskItems: SliceEdit[];
}

const LIST_TOKEN_RE =
  /<(\/?)(ul|ol)(\s[^>]*)?>|<li>\s*(<p(?:\s[^>]*)?>)?\s*<input\b([^>]*\btype=["']checkbox["'][^>]*)>\s*/gi;

export function normalizeTaskListsForTipTap(html: string): string {
  if (!html.includes('checkbox')) return html;

  const stack: ListFrame[] = [];
  const edits: SliceEdit[] = [];

  LIST_TOKEN_RE.lastIndex = 0;
  for (let match = LIST_TOKEN_RE.exec(html); match !== null; match = LIST_TOKEN_RE.exec(html)) {
    const tag = match[2]?.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      const isClosing = match[1] === '/';
      if (!isClosing) {
        const attrs = match[3] ?? '';
        stack.push({
          kind: tag,
          bareUl: tag === 'ul' && attrs.trim() === '',
          openStart: match.index,
          openEnd: match.index + match[0].length,
          taskItems: [],
        });
      } else {
        // Pop back to the innermost matching open list tag, if any.
        let matchIdx = -1;
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (stack[i].kind === tag) {
            matchIdx = i;
            break;
          }
        }
        if (matchIdx !== -1) {
          const frame = stack[matchIdx];
          stack.length = matchIdx;
          if (frame.bareUl && frame.taskItems.length > 0) {
            edits.push({
              start: frame.openStart,
              end: frame.openEnd,
              replacement: '<ul data-type="taskList">',
            });
            for (const itemEdit of frame.taskItems) {
              edits.push(itemEdit);
            }
          }
        }
      }
      continue;
    }

    // Matched a `<li> ... <input type="checkbox" ...>` task-item prefix.
    const enclosing = stack[stack.length - 1];
    if (!enclosing || !enclosing.bareUl) continue;

    const pTag = match[4] ?? '';
    const inputAttrs = match[5] ?? '';
    const checked = /\bchecked\b/i.test(inputAttrs);
    enclosing.taskItems.push({
      start: match.index,
      end: match.index + match[0].length,
      replacement: `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}">${pTag}`,
    });
  }

  if (edits.length === 0) return html;

  edits.sort((a, b) => a.start - b.start);
  const parts: string[] = [];
  let cursor = 0;
  for (const edit of edits) {
    if (edit.start > cursor) {
      parts.push(html.slice(cursor, edit.start));
    }
    parts.push(edit.replacement);
    cursor = edit.end;
  }
  if (cursor < html.length) {
    parts.push(html.slice(cursor));
  }
  return parts.join('');
}
