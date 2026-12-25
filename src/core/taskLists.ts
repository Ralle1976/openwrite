/**
 * Convert GFM-style `<li><input type="checkbox">` markup into TipTap task list nodes.
 * Lives in its own module so `markdown.ts` and `htmlCodec.ts` can both use it
 * without importing each other.
 */
const LIST_TAG_RE = /<(\/)?ul\b[^>]*>/gi;
const CHECKBOX_ITEM_RE = /<li>\s*(<p>)?\s*<input\b([^>]*type=["']checkbox["'][^>]*)>\s*/gi;

/** A list that is still open: where its tag lies in the output, and where its own text lies. */
interface OpenList {
  tagIndex: number;
  /** Only a list written as `<ul>` turns into a task list; one that already is one stays as it is. */
  convertible: boolean;
  own: number[];
}

export function normalizeTaskListsForTipTap(html: string): string {
  // An item belongs to the list that opened last, so a list is converted when
  // it closes and its own text is known — the lists nested in it are done by
  // then, and a list that never closes stays as it was written.
  const out: string[] = [];
  const open: OpenList[] = [];
  let cursor = 0;

  for (let tag = LIST_TAG_RE.exec(html); tag; tag = LIST_TAG_RE.exec(html)) {
    const list = open.at(-1);
    if (list?.convertible) list.own.push(out.length);
    out.push(html.slice(cursor, tag.index));

    if (!tag[1]) {
      open.push({ tagIndex: out.length, convertible: tag[0] === '<ul>', own: [] });
    } else {
      const closed = open.pop();
      if (closed?.convertible && writeTaskItems(out, closed.own)) {
        out[closed.tagIndex] = '<ul data-type="taskList">';
      }
    }
    out.push(tag[0]);
    cursor = tag.index + tag[0].length;
  }
  out.push(html.slice(cursor));

  return out.join('');
}

/** Write the checkbox items of the text as task items; whether there were any. */
function writeTaskItems(out: string[], indexes: number[]): boolean {
  let found = false;
  for (const index of indexes) {
    out[index] = out[index].replace(
      CHECKBOX_ITEM_RE,
      (_match, pTag: string | undefined, attrs: string) => {
        found = true;
        const checked = /\bchecked\b/i.test(attrs);
        return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}">${pTag ?? ''}`;
      },
    );
  }
  return found;
}
