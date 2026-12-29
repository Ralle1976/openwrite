import {
  DOMParser as ProseMirrorDOMParser,
  type Node as ProseMirrorNode,
  type ParseOptions,
  type Schema,
} from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import type { TipTapNode } from '../types/document';
import {
  exceedsSidecarDocDepth,
  isImportableSidecarDoc,
  MAX_SIDECAR_DOC_DEPTH,
  sanitizeSidecarDoc,
  SidecarDepthError,
} from './importGuards';
import { isKeepingOn } from './keepSetting';
import type { LocalSessionStore } from './sessionStore';

export type SessionHydrationResult = 'applied' | 'unreadable';

/** The slice of a TipTap editor that session hydration reads from and replaces. */
export interface HydrationTarget {
  schema: Schema;
  readonly state: EditorState;
  view: { updateState(state: EditorState): void };
}

function exceedsNodeDepth(
  node: ProseMirrorNode,
  maxDepth: number = MAX_SIDECAR_DOC_DEPTH,
): boolean {
  const walk = (current: ProseMirrorNode, depth: number): boolean => {
    if (depth > maxDepth) return true;
    for (let i = 0; i < current.childCount; i += 1) {
      if (walk(current.child(i), depth + 1)) return true;
    }
    return false;
  };
  return walk(node, 0);
}

/**
 * Parse imported HTML against the editor schema and enforce the same depth cap
 * as session hydration and sidecar import so nothing accepted into the editor
 * becomes unreadable on reload.
 */
export function parseHtmlSessionDocument(
  schema: Schema,
  html: string,
  parseOptions?: ParseOptions,
): ProseMirrorNode | null {
  if (typeof DOMParser === 'undefined') return null;
  const parsed = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const doc = ProseMirrorDOMParser.fromSchema(schema).parse(parsed.body, parseOptions);
  return exceedsNodeDepth(doc) ? null : doc;
}

/**
 * Reject persisted session documents exceeding `MAX_SIDECAR_DOC_DEPTH` before
 * writing so autosave never overwrites a readable session with one that reload
 * will reject.
 */
export function guardSessionDocStore(
  store: LocalSessionStore<unknown>,
): LocalSessionStore<unknown> {
  return {
    ...store,
    async save(value: unknown) {
      if (!isKeepingOn()) {
        return store.save(value);
      }
      if (isImportableSidecarDoc(value) && exceedsSidecarDocDepth(value as TipTapNode)) {
        return { ok: false, backend: 'memory', error: new SidecarDepthError() };
      }
      return store.save(value);
    },
  };
}

/**
 * Parse a persisted document into a node the editor can render, or null when
 * the editor cannot read it (unknown node or mark, invalid structure, or a
 * value that is not a root document).
 */
export function parseSessionDocument(schema: Schema, value: unknown): ProseMirrorNode | null {
  if (!value || typeof value !== 'object' || typeof (value as { type?: unknown }).type !== 'string') {
    return null;
  }
  try {
    const candidate = isImportableSidecarDoc(value)
      ? sanitizeSidecarDoc(value as TipTapNode)
      : value;
    const node = schema.nodeFromJSON(candidate);
    node.check();
    return node.type === schema.topNodeType ? node : null;
  } catch {
    return null;
  }
}

/** The blank page the editor falls back to when a stored document is unreadable. */
function blankDocument(schema: Schema): ProseMirrorNode {
  return schema.topNodeType.createAndFill() ?? schema.topNodeType.create();
}

/**
 * Start the editing session at a persisted document.
 *
 * The editor state is rebuilt instead of being replaced by a transaction, so
 * the undo history begins with this document: the first `Ctrl+Z` of a session
 * has nothing to undo instead of reverting to the content the editor was
 * created with, and nothing dispatched before hydration can leak into the
 * history.
 */
export function applySessionDocument(
  target: HydrationTarget,
  value: unknown,
): SessionHydrationResult {
  const node = parseSessionDocument(target.schema, value);
  target.view.updateState(
    EditorState.create({
      schema: target.schema,
      doc: node ?? blankDocument(target.schema),
      plugins: target.state.plugins,
    }),
  );
  return node ? 'applied' : 'unreadable';
}

export type SessionRestoreResult = 'applied' | 'unreadable' | 'unreadable-locked';

/**
 * Start the editing session at a stored document and decide whether it may
 * continue. When the editor cannot read the document, a copy has to be stored
 * first: `keepCopy` reports whether it could. Without the copy the session must
 * stay read-only, because the blank page would otherwise replace the only copy
 * of the document.
 */
export async function restoreSessionDocument(
  target: HydrationTarget,
  value: unknown,
  keepCopy: (raw: unknown) => Promise<boolean>,
): Promise<SessionRestoreResult> {
  if (applySessionDocument(target, value) === 'applied') return 'applied';
  return (await keepCopy(value)) ? 'unreadable' : 'unreadable-locked';
}
