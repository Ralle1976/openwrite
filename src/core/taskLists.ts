const TASK_ITEM_RE = /<li>(\s*(?:<p>)?\s*<input\b([^>]*type=["']checkbox["'][^>]*)>\s*)/gi;

/**
 * Convert GFM-style `<li><input type="checkbox">` markup into TipTap task list nodes.
 * Lives in its own module so `markdown.ts` and `htmlCodec.ts` can both use it
 * without importing each other.
 */
const UL_CLOSE_RE = /<\/ul>/gi;

export function normalizeTaskListsForTipTap(html: string): string {
  // Past the last `</ul>` no list can close, and the search below would restart at every `<ul>` there.
  let closed = 0;
  for (let match = UL_CLOSE_RE.exec(html); match; match = UL_CLOSE_RE.exec(html)) closed = UL_CLOSE_RE.lastIndex;
  const lists = html.slice(0, closed).replace(/<ul>([\s\S]*?)<\/ul>/gi, (fullMatch, inner: string) => {
    if (!TASK_ITEM_RE.test(inner)) {
      TASK_ITEM_RE.lastIndex = 0;
      return fullMatch;
    }
    TASK_ITEM_RE.lastIndex = 0;
    const converted = inner.replace(
      /<li>\s*(<p>)?\s*<input\b([^>]*type=["']checkbox["'][^>]*)>\s*/gi,
      (_m, pTag: string | undefined, attrs: string) => {
        const checked = /\bchecked\b/i.test(attrs);
        return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}">${pTag ?? ''}`;
      },
    );
    return `<ul data-type="taskList">${converted}</ul>`;
  });
  return lists + html.slice(closed);
}
