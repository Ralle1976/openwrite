/**
 * Schreibprüfung — the marks of the proofing in the document and the commands
 * that change them.
 *
 * The findings are decorations: they live in the view only, so they never
 * reach an export, the print output or the stored document. The rules live in
 * `src/core/proofing/`.
 */
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { issuesFromRuns, textOfRuns } from '../core/proofing/check';
import { resolveProofLanguage } from '../core/proofing/state';
import { collectProofRuns } from '../core/proofing/words';
import type { ProofIssue, ProofLanguage, ProofLanguageSetting } from '../core/proofing/types';
import { newChangeId, rangeFullyMarked } from '../core/trackChanges';
import { createDurablePluginState } from './pluginState';
import { changeMarkTypes, trackChangesPluginKey } from './trackChangesPlugin';

/** What the plugin has to know to mark a document. */
export interface ProofingPluginState {
  setting: ProofLanguageSetting;
  /** Lower-cased keys the writer asked to be left alone. */
  ignored: string[];
  /** The language of the interface, used when a text does not decide itself. */
  fallback: ProofLanguage;
}

/** A correction the writer asked for. */
export interface ProofFix {
  from: number;
  to: number;
  replacement: string;
}

export const proofingPluginKey = new PluginKey<ProofingPluginState>('proofing');

const INITIAL_STATE: ProofingPluginState = {
  setting: 'auto',
  ignored: [],
  fallback: 'en',
};

/** The language the rules run in for the given state, or `null` when off. */
export function proofLanguage(state: EditorState): ProofLanguage | null {
  const pluginState = proofingPluginKey.getState(state);
  if (!pluginState) return null;
  return resolveProofLanguage(
    pluginState.setting,
    textOfRuns(collectProofRuns(state.doc)),
    pluginState.fallback,
  );
}

/** Every finding of the document of the given state. */
export function proofIssues(state: EditorState): ProofIssue[] {
  const pluginState = proofingPluginKey.getState(state);
  if (!pluginState) return [];
  const runs = collectProofRuns(state.doc);
  const language = resolveProofLanguage(pluginState.setting, textOfRuns(runs), pluginState.fallback);
  return issuesFromRuns(runs, { language, ignored: new Set(pluginState.ignored) });
}

/**
 * Write a correction into a transaction.
 *
 * While the changes are recorded, the wrong text stays as a deletion and the
 * correction is added as an insertion — the way the same correction would look
 * if it had been typed. Returns false when there is nothing to correct.
 */
export function applyProofFixToTransaction(
  state: EditorState,
  tr: Transaction,
  fix: ProofFix,
): boolean {
  const { from, to, replacement } = fix;
  if (!(to > from) || !replacement) return false;

  const tracking = trackChangesPluginKey.getState(state);
  const { insertion, deletion } = changeMarkTypes(state.schema);
  const record =
    Boolean(tracking?.tracking) &&
    insertion !== null &&
    deletion !== null &&
    !rangeFullyMarked(state.doc, from, to, insertion);

  if (record && insertion && deletion) {
    const author = tracking?.author ?? '';
    const date = new Date().toISOString();
    tr.removeMark(from, to, insertion);
    tr.addMark(from, to, deletion.create({ changeId: newChangeId(), author, date }));
    tr.insertText(replacement, to);
    // The inserted text inherits the marks of the position it lands on — the
    // deletion among them, which would strike the correction through as well.
    tr.removeMark(to, to + replacement.length, deletion);
    tr.addMark(
      to,
      to + replacement.length,
      insertion.create({ changeId: newChangeId(), author, date }),
    );
    return true;
  }

  tr.insertText(replacement, from, to);
  return true;
}

/** The plugin that draws the findings and keeps the state of the proofing. */
export function createProofingPlugin(): Plugin<ProofingPluginState> {
  // The ignored words belong to the session, so they have to survive the
  // rebuild of the editor state that the session hydration performs.
  const durable = createDurablePluginState(INITIAL_STATE, (meta, prev) => ({
    setting: meta.setting ?? prev.setting,
    ignored: meta.ignored ?? prev.ignored,
    fallback: meta.fallback ?? prev.fallback,
  }));

  return new Plugin<ProofingPluginState>({
    key: proofingPluginKey,
    state: {
      init: () => durable.init(),
      apply: (tr, prev) => {
        const meta = tr.getMeta(proofingPluginKey) as Partial<ProofingPluginState> | undefined;
        return durable.apply(meta, prev);
      },
    },
    props: {
      decorations(state) {
        const issues = proofIssues(state);
        if (issues.length === 0) return DecorationSet.empty;
        return DecorationSet.create(
          state.doc,
          issues.map((issue) =>
            Decoration.inline(issue.from, issue.to, {
              class: `ow-proof-mark is-${issue.kind}`,
            }),
          ),
        );
      },
    },
  });
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    proofing: {
      setProofingState: (state: Partial<ProofingPluginState>) => ReturnType;
      applyProofFix: (fix: ProofFix) => ReturnType;
    };
  }
}

export const Proofing = Extension.create({
  name: 'proofing',

  addCommands() {
    return {
      setProofingState:
        (next: Partial<ProofingPluginState>) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(tr.setMeta(proofingPluginKey, next));
          }
          return true;
        },

      applyProofFix:
        (fix: ProofFix) =>
        ({ state, tr, dispatch }) => {
          const applied = applyProofFixToTransaction(state, tr, fix);
          if (applied && dispatch) dispatch(tr);
          return applied;
        },
    };
  },

  addProseMirrorPlugins() {
    return [createProofingPlugin()];
  },
});
