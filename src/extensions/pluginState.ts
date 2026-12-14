/**
 * A plugin state that outlives a rebuild of the editor state.
 *
 * The session hydration replaces the editor state, and ProseMirror runs `init`
 * on every plugin — which resets a plugin that keeps its state only there.
 *
 * Two plugins hold session state: the proofing (the words the writer asked to
 * be left alone) and the change recording (whether it runs, and under which
 * name). Both come from the session store and must survive the rebuild —
 * otherwise the toolbar shows a recording that no longer records, and the
 * ignored words come back as findings.
 *
 * The holder keeps the last value in the plugin's own closure, so `init`
 * restores it. The plugin belongs to one editor, so two editors never share it.
 */
export interface DurablePluginState<T> {
  /** The state of a freshly created editor state. */
  init: () => T;
  /** The state after a transaction that carried an update. */
  apply: (meta: Partial<T> | undefined, prev: T) => T;
}

export function createDurablePluginState<T>(
  initial: T,
  merge: (meta: Partial<T>, prev: T) => T,
): DurablePluginState<T> {
  let current = initial;

  return {
    init: () => current,
    apply: (meta, prev) => {
      if (!meta) return prev;
      current = merge(meta, prev);
      return current;
    },
  };
}
