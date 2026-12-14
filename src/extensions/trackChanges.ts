/**
 * Änderungsverfolgung — the marks and the commands of the tracked changes.
 *
 * An insertion is text that carries the `insertion` mark, a deletion is text
 * that is not removed but carries the `deletion` mark. The editing rules live
 * in `trackChangesPlugin.ts`, the logic in `src/core/trackChanges.ts`.
 */
import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import type { Node, Schema } from '@tiptap/pm/model';
import {
  applyAllDecisions,
  applyDecision,
  changeById,
  collectChanges,
  type TrackedChange,
} from '../core/trackChanges';
import {
  changeMarkTypes,
  createTrackChangesPlugin,
  trackChangesPluginKey,
} from './trackChangesPlugin';

/** Name of the mark that carries an inserted text. */
export const INSERTION_MARK_NAME = 'insertion';
/** Name of the mark that carries a deleted text. */
export const DELETION_MARK_NAME = 'deletion';

/** Format an inline tooltip showing change author and timestamp on hover. */
function changeTooltip(kind: 'insertion' | 'deletion', author: unknown, date: unknown): Record<string, string> {
  const who = String(author ?? '').trim();
  const rawDate = String(date ?? '').trim();
  const formatted = rawDate ? rawDate.slice(0, 16).replace('T', ' ') : '';
  const prefix = kind === 'insertion' ? '+' : '−';
  const label = [prefix, who, formatted].filter(Boolean).join(' · ');
  return label ? { title: label } : {};
}

/** The attributes both change marks carry. */
function changeAttributes(kind: 'insertion' | 'deletion') {
  return {
    changeId: {
      default: '',
      parseHTML: (element: HTMLElement) => element.getAttribute('data-change-id') ?? '',
      renderHTML: (attributes: Record<string, unknown>) => ({
        'data-change-id': String(attributes.changeId ?? ''),
      }),
    },
    author: {
      default: '',
      parseHTML: (element: HTMLElement) => element.getAttribute('data-author') ?? '',
      renderHTML: (attributes: Record<string, unknown>) => ({
        'data-author': String(attributes.author ?? ''),
        ...changeTooltip(kind, attributes.author, attributes.date),
      }),
    },
    date: {
      default: '',
      parseHTML: (element: HTMLElement) => element.getAttribute('data-date') ?? '',
      renderHTML: (attributes: Record<string, unknown>) => ({
        'data-date': String(attributes.date ?? ''),
      }),
    },
  };
}

/** A text that was inserted while the tracking was on. */
export const Insertion = Mark.create({
  name: INSERTION_MARK_NAME,
  // Typing behind an insertion must not silently join it — the plugin decides
  // which change a new text belongs to.
  inclusive: false,
  // The mark has to win against the strikethrough of the editor, which reads
  // the same `<del>` tag.
  priority: 200,

  addAttributes() {
    return changeAttributes('insertion');
  },

  parseHTML() {
    return [{ tag: 'ins[data-change-id]' }, { tag: 'ins' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['ins', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
});

/** A text that was deleted while the tracking was on; it stays visible. */
export const Deletion = Mark.create({
  name: DELETION_MARK_NAME,
  inclusive: false,
  // The strikethrough of the editor reads `<del>` as well — the deletion has to
  // win, or an imported change comes back as a crossed-out text.
  priority: 200,

  addAttributes() {
    return changeAttributes('deletion');
  },

  parseHTML() {
    return [{ tag: 'del[data-change-id]' }, { tag: 'del' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['del', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    trackChanges: {
      setTrackChanges: (tracking: boolean) => ReturnType;
      toggleTrackChanges: () => ReturnType;
      setChangeAuthor: (author: string) => ReturnType;
      acceptChange: (changeId: string) => ReturnType;
      rejectChange: (changeId: string) => ReturnType;
      acceptAllChanges: () => ReturnType;
      rejectAllChanges: () => ReturnType;
    };
  }
}

/** The pending changes of a document. */
export function pendingChanges(schema: Schema, doc: Node): TrackedChange[] {
  const { insertion, deletion } = changeMarkTypes(schema);
  if (!insertion || !deletion) return [];
  return collectChanges(doc, insertion, deletion);
}

export const TrackChanges = Extension.create({
  name: 'trackChanges',

  addCommands() {
    // The commands work on the transaction of the chain: the editor writes it
    // when the command returns.
    return {
      setTrackChanges:
        (tracking: boolean) =>
        ({ tr }) => {
          tr.setMeta(trackChangesPluginKey, { tracking });
          return true;
        },
      toggleTrackChanges:
        () =>
        ({ editor }) => {
          const state = trackChangesPluginKey.getState(editor.state);
          editor.commands.setTrackChanges(!(state?.tracking ?? false));
          return true;
        },
      setChangeAuthor:
        (author: string) =>
        ({ tr }) => {
          tr.setMeta(trackChangesPluginKey, { author });
          return true;
        },
      acceptChange:
        (changeId: string) =>
        ({ state, tr }) => {
          const { insertion, deletion } = changeMarkTypes(state.schema);
          if (!insertion || !deletion) return false;
          const change = changeById(state.doc, changeId, insertion, deletion);
          if (!change) return false;
          applyDecision(tr, change, 'accept', insertion, deletion);
          return true;
        },
      rejectChange:
        (changeId: string) =>
        ({ state, tr }) => {
          const { insertion, deletion } = changeMarkTypes(state.schema);
          if (!insertion || !deletion) return false;
          const change = changeById(state.doc, changeId, insertion, deletion);
          if (!change) return false;
          applyDecision(tr, change, 'reject', insertion, deletion);
          return true;
        },
      acceptAllChanges:
        () =>
        ({ state, tr }) => {
          const { insertion, deletion } = changeMarkTypes(state.schema);
          if (!insertion || !deletion) return false;
          const count = applyAllDecisions(tr, state.doc, 'accept', insertion, deletion);
          return count > 0;
        },
      rejectAllChanges:
        () =>
        ({ state, tr }) => {
          const { insertion, deletion } = changeMarkTypes(state.schema);
          if (!insertion || !deletion) return false;
          const count = applyAllDecisions(tr, state.doc, 'reject', insertion, deletion);
          return count > 0;
        },
    };
  },

  addProseMirrorPlugins() {
    return [createTrackChangesPlugin(this.editor)];
  },
});
