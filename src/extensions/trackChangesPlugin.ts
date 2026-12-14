/**
 * Änderungsverfolgung — the editing rules of the tracked changes.
 *
 * While the tracking is on, typing marks the new text as an insertion and
 * deleting keeps the text and strikes it through. The rules live here, the
 * marks and the commands live in `trackChanges.ts`.
 */
import { Slice, type Mark, type MarkType, type Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/core';
import {
  recordableBlock,
  trackedParagraphJoinBackward,
  trackedParagraphJoinForward,
  trackedParagraphSplit,
} from '../core/paragraphMarks';
import {
  markSliceAsInsertion,
  strikeRange,
  trackedPaste,
  trackedRangeDelete,
} from '../core/paragraphMarkRange';
import { newChangeId, rangeFullyMarked } from '../core/trackChanges';
import { createDurablePluginState } from './pluginState';

/** State of the tracking: is it on, and who is the author of the changes. */
export interface TrackChangesState {
  tracking: boolean;
  author: string;
}

export const trackChangesPluginKey = new PluginKey<TrackChangesState>('trackChanges');

/** The two mark types of a schema, empty when the schema does not know them. */
export function changeMarkTypes(schema: {
  marks: Record<string, MarkType>;
}): { insertion: MarkType | null; deletion: MarkType | null } {
  return {
    insertion: schema.marks.insertion ?? null,
    deletion: schema.marks.deletion ?? null,
  };
}

/**
 * The insertion the caret stands behind.
 *
 * Typing behind an insertion continues the same change — with its author and
 * its date, so that the text stays one change in the document.
 */
function insertionBefore(doc: Node, position: number, insertion: MarkType): Mark | null {
  if (position <= 0) return null;
  const $pos = doc.resolve(position);
  if ($pos.parentOffset === 0) return null;
  const node = $pos.nodeBefore;
  if (!node || !node.isText) return null;
  return node.marks.find((candidate) => candidate.type === insertion) ?? null;
}

/** First change mark of `markType` encountered inside `[from, to]`. */
function firstMarkInRange(doc: Node, from: number, to: number, markType: MarkType): Mark | null {
  const result: { mark: Mark | null } = { mark: null };
  doc.nodesBetween(from, to, (node) => {
    if (result.mark) return false;
    result.mark = node.marks.find((candidate) => candidate.type === markType) ?? null;
  });
  return result.mark;
}

/** The plugin that turns the typing and the deleting into changes. */
export function createTrackChangesPlugin(editor: Editor): Plugin<TrackChangesState> {
  // The recording belongs to the session, so it has to survive the rebuild of
  // the editor state that the session hydration performs.
  const durable = createDurablePluginState<TrackChangesState>(
    { tracking: false, author: '' },
    (meta, prev) => ({
      tracking: meta.tracking ?? prev.tracking,
      author: meta.author ?? prev.author,
    }),
  );

  return new Plugin<TrackChangesState>({
    key: trackChangesPluginKey,
    state: {
      init: () => durable.init(),
      apply: (tr, prev) => {
        const meta = tr.getMeta(trackChangesPluginKey) as Partial<TrackChangesState> | undefined;
        return durable.apply(meta, prev);
      },
    },
    props: {
      handleTextInput(view, from, to, text) {
        const pluginState = trackChangesPluginKey.getState(view.state);
        if (!pluginState?.tracking) return false;
        const { insertion, deletion } = changeMarkTypes(view.state.schema);
        if (!insertion || !deletion) return false;

        const tr = view.state.tr;

        if (to > from && rangeFullyMarked(view.state.doc, from, to, insertion)) {
          // The text never existed outside this session: it simply goes. The
          // typed text stays under the tracking — it continues the change the
          // replaced text carried, the way typing behind an insertion does.
          const previous = firstMarkInRange(view.state.doc, from, to, insertion);
          const changeId = String(previous?.attrs.changeId ?? '') || newChangeId();
          const author = String(previous?.attrs.author ?? '') || pluginState.author;
          const date = String(previous?.attrs.date ?? '') || new Date().toISOString();
          tr.insertText(text, from, to);
          tr.addMark(from, from + text.length, insertion.create({ changeId, author, date }));
          view.dispatch(tr);
          return true;
        }

        // Typing behind an insertion continues that change: the same id, the
        // same author and the same date keep the text one change.
        const previous = insertionBefore(view.state.doc, from, insertion);
        const changeId = previous ? String(previous.attrs.changeId ?? '') : newChangeId();
        const author = previous ? String(previous.attrs.author ?? '') : pluginState.author;
        const date = previous ? String(previous.attrs.date ?? '') : new Date().toISOString();
        tr.insertText(text, from);
        tr.addMark(from, from + text.length, insertion.create({ changeId, author, date }));
        if (to > from) {
          // The replaced text stays in the document as a tracked deletion.
          const replaced = from + text.length;
          tr.removeMark(replaced, to + text.length, insertion);
          tr.addMark(
            replaced,
            to + text.length,
            deletion.create({ changeId: newChangeId(), author, date }),
          );
        }
        view.dispatch(tr);
        return true;
      },

      handleKeyDown(view, event) {
        const pluginState = trackChangesPluginKey.getState(view.state);
        if (!pluginState?.tracking) return false;
        if (
          event.key !== 'Enter' &&
          event.key !== 'Backspace' &&
          event.key !== 'Delete'
        ) {
          return false;
        }

        const { insertion, deletion } = changeMarkTypes(view.state.schema);
        if (!insertion || !deletion) return false;

        // A break between two plain paragraphs is recorded the way a Word
        // file records it: as the change of the paragraph mark, not as a
        // structural step the document takes right away.
        const tools = { insertion, deletion, author: pluginState.author, date: new Date().toISOString() };
        const boundaryTr =
          event.key === 'Enter'
            ? trackedParagraphSplit(view.state, tools)
            : event.key === 'Backspace'
              ? trackedParagraphJoinBackward(view.state, tools)
              : trackedParagraphJoinForward(view.state, tools);
        if (boundaryTr) {
          view.dispatch(boundaryTr);
          return true;
        }
        if (event.key === 'Enter') return false;

        // A selection that reaches across paragraphs records the breaks it
        // takes: the tail, the head and every break between them, the way a
        // Word reviewer reads the range.
        const rangeTr = trackedRangeDelete(view.state, tools);
        if (rangeTr) {
          view.dispatch(rangeTr);
          return true;
        }

        const { selection, doc } = view.state;
        const { from, to, empty } = selection;
        let start = from;
        let end = to;
        if (empty) {
          if (event.key === 'Backspace') {
            if (from <= 1) return false;
            start = from - 1;
            end = from;
          } else {
            if (from >= doc.content.size) return false;
            start = from;
            end = from + 1;
          }
          // Nothing to mark: the caret stands before a block or between two
          // inline nodes.
          if (doc.textBetween(start, end) === '') return false;
        }

        const tr = view.state.tr;
        strikeRange(tr, doc, start, end, tools);
        // The caret stands before the struck text: the text is still there.
        tr.setSelection(TextSelection.near(tr.doc.resolve(start)));
        view.dispatch(tr);
        return true;
      },

      /**
       * A paste over a selection takes the rule of the range, not the default
       * one: the replaced text would otherwise leave the document unrecorded.
       * A paste at a collapsed caret keeps the default path — the slice is
       * already marked by `transformPasted` and its breaks are changes.
       */
      handlePaste(view, _event, slice) {
        const pluginState = trackChangesPluginKey.getState(view.state);
        if (!pluginState?.tracking) return false;
        // Nothing parsed out of the clipboard: the default path decides, and
        // a paste that carries no content must not strike the selection.
        if (slice.content.size === 0) return false;
        // At a collapsed caret only a slice of whole blocks is the rule's:
        // the cut it makes into the block is a change. A slice open on both
        // ends continues the text and keeps the default path, and so does a
        // caret at a block boundary, where the slice leaves no new break.
        if (view.state.selection.empty) {
          const fullyOpen = slice.openStart > 0 && slice.openEnd > 0;
          const $caret = view.state.doc.resolve(view.state.selection.from);
          const midBlock =
            $caret.depth === 1 &&
            recordableBlock($caret.parent) &&
            $caret.parentOffset > 0 &&
            $caret.parentOffset < $caret.parent.content.size;
          if (fullyOpen || !midBlock) return false;
        }
        const { insertion, deletion } = changeMarkTypes(view.state.schema);
        if (!insertion || !deletion) return false;

        view.dispatch(
          trackedPaste(view.state, slice, {
            insertion,
            deletion,
            author: pluginState.author,
            date: new Date().toISOString(),
          }),
        );
        return true;
      },

      handleDOMEvents: {
        cut(view, event) {
          const pluginState = trackChangesPluginKey.getState(view.state);
          if (!pluginState?.tracking) return false;
          const { insertion, deletion } = changeMarkTypes(view.state.schema);
          if (!insertion || !deletion) return false;

          const { from, to, empty } = view.state.selection;
          if (empty) return false;

          // The clipboard carries the breaks of the range, so a paste puts
          // the paragraphs back the way the cut took them.
          event.clipboardData?.setData('text/plain', view.state.doc.textBetween(from, to, '\n'));
          event.preventDefault();

          // A cross-paragraph cut records the breaks it takes, the way the
          // Backspace/Delete rule of the same range does.
          const tools = { insertion, deletion, author: pluginState.author, date: new Date().toISOString() };
          const rangeTr = trackedRangeDelete(view.state, tools);
          if (rangeTr) {
            view.dispatch(rangeTr);
            return true;
          }

          const tr = view.state.tr;
          strikeRange(tr, view.state.doc, from, to, tools);
          tr.setSelection(TextSelection.near(tr.doc.resolve(from)));
          view.dispatch(tr);
          return true;
        },
      },

      transformPasted(slice) {
        const pluginState = trackChangesPluginKey.getState(editor.state);
        if (!pluginState?.tracking) return slice;
        const { insertion } = changeMarkTypes(editor.state.schema);
        if (!insertion) return slice;
        const marked = markSliceAsInsertion(
          slice.content,
          insertion,
          pluginState.author,
          new Date().toISOString(),
          newChangeId(),
        );
        return new Slice(marked, slice.openStart, slice.openEnd);
      },
    },
  });
}
