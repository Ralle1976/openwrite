import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  bandVariantOf,
  insertBandToken,
  type BandTarget,
} from '../core/headerFooterEditing';
import { withBandEdit } from '../core/bandChangeReview';
import { newChangeId } from '../core/trackChanges';
import { bandsOfVariant } from '../core/pageSetup';
import { isBandTemplateTooLong } from '../core/headerFooterTemplate';
import type { HeaderFooterToken } from '../core/headerFooterTemplate';
import type { BandVariant, EditorMode, PageSetup } from '../types/document';

interface BandEditingArgs {
  editor: Editor | null;
  /** False until the stored session is loaded; bands stay inert before that. */
  editingReleased: boolean;
  mode: EditorMode;
  pageSetup: PageSetup;
  setPageSetup: React.Dispatch<React.SetStateAction<PageSetup>>;
  /** True while the changes are recorded; a band edit then keeps its marks. */
  tracking: boolean;
  /** The name an edit is recorded under, as the body changes carry it. */
  author: string;
}

/**
 * The open header or footer band on the page.
 *
 * One slot for the whole app — opening a band dims the document and a click
 * into the text, `Enter`, `Escape` or the context row's return button closes
 * it again and hands the focus back where the document had it. The paged
 * preview has no document to edit, so the half that was edited takes it there.
 */
export function useBandEditing({
  editor,
  editingReleased,
  mode,
  pageSetup,
  setPageSetup,
  tracking,
  author,
}: BandEditingArgs) {
  const [openBand, setOpenBand] = useState<BandTarget | null>(null);
  const [caretSignal, setCaretSignal] = useState<{
    side: BandTarget['side'];
    start: number;
    end: number;
    nonce: number;
  } | null>(null);
  // Where the document caret sat when the band opened; it is restored on close.
  const editorCaretRef = useRef<number | null>(null);
  // The open band, still readable by the close after the state has been reset.
  const openBandRef = useRef<BandTarget | null>(null);
  // The half the focus goes back to once the close has rendered it at rest.
  const [halfToFocus, setHalfToFocus] = useState<string | null>(null);
  const fieldRefs = useRef<Partial<Record<BandTarget['side'], HTMLInputElement | null>>>({});
  const activeSideRef = useRef<BandTarget['side']>('left');
  const nonceRef = useRef(0);

  const registerBandField = useCallback(
    (side: BandTarget['side'], element: HTMLInputElement | null) => {
      fieldRefs.current[side] = element;
    },
    [],
  );

  const markActiveField = useCallback((side: BandTarget['side']) => {
    activeSideRef.current = side;
  }, []);

  const openBandAt = useCallback(
    (target: BandTarget) => {
      if (!editingReleased) return;
      if (mode === 'write' && editor && !editor.isDestroyed) {
        editorCaretRef.current = editor.state.selection.from;
      }
      activeSideRef.current = target.side;
      // A command opens a band without a page; the paged preview shows the
      // first page's band then.
      const page = mode === 'preview' && target.page === undefined ? 1 : target.page;
      openBandRef.current = { ...target, page };
      setOpenBand(openBandRef.current);
    },
    [editor, editingReleased, mode],
  );

  const closeBand = useCallback(() => {
    const target = openBandRef.current;
    openBandRef.current = null;
    setOpenBand(null);
    setCaretSignal(null);
    const position = editorCaretRef.current;
    editorCaretRef.current = null;
    if (mode !== 'write' || !editor || editor.isDestroyed) {
      // The half is rendered at rest by the close itself, so the effect below
      // hands it the focus.
      if (target) {
        setHalfToFocus(
          `.ow-band[data-band="${target.band}"][data-band-page="${target.page}"] .ow-band-half.is-${target.side}`,
        );
      }
      return;
    }
    if (position !== null) {
      editor.chain().focus().setTextSelection(position).run();
    } else {
      editor.commands.focus();
    }
  }, [editor, mode]);

  useEffect(() => {
    if (!halfToFocus) return;
    document.querySelector<HTMLElement>(halfToFocus)?.focus();
    setHalfToFocus(null);
  }, [halfToFocus]);

  // The mode that opened a band owns it: switching between Write and Paged
  // Preview closes the band instead of leaving fields on a sheet that is gone.
  useEffect(() => {
    setOpenBand(null);
    setCaretSignal(null);
    editorCaretRef.current = null;
    openBandRef.current = null;
  }, [mode]);

  /** Write one half back into the page setup; with the recording on, the edit is marked. */
  const setHalfValue = useCallback(
    (
      band: BandTarget['band'],
      side: BandTarget['side'],
      value: string,
      variant: BandVariant = 'running',
    ) => {
      setPageSetup((prev) =>
        withBandEdit(prev, band, side, value, variant, {
          tracking,
          author,
          date: new Date().toISOString(),
          newChangeId,
        }),
      );
    },
    [author, setPageSetup, tracking],
  );

  /** Move the caret (or selection) of an open half after a rendered change. */
  const queueCaret = useCallback((side: BandTarget['side'], start: number, end: number) => {
    nonceRef.current += 1;
    setCaretSignal({ side, start, end, nonce: nonceRef.current });
  }, []);

  /** Insert a token in place of the active half's selection. */
  const insertTokenAtCaret = useCallback(
    (token: HeaderFooterToken) => {
      if (!openBand) return;
      const side = activeSideRef.current;
      const element = fieldRefs.current[side];
      const variant = bandVariantOf(openBand);
      const template = (bandsOfVariant(pageSetup, variant)[openBand.band] ?? pageSetup[openBand.band])[side];
      const selection =
        element && element.selectionStart !== null && element.selectionEnd !== null
          ? { start: element.selectionStart, end: element.selectionEnd }
          : { start: template.length, end: template.length };
      const result = insertBandToken(template, selection, token);
      if (!result.inserted) return;
      // The length rule has answered already, so the edit cannot be refused.
      setPageSetup((prev) =>
        withBandEdit(prev, openBand.band, side, result.template, variant, {
          tracking,
          author,
          date: new Date().toISOString(),
          newChangeId,
        }),
      );
      queueCaret(side, result.caret, result.caret);
    },
    [author, openBand, pageSetup, queueCaret, setPageSetup, tracking],
  );

  /** Plain text at the active half's caret — a merge placeholder (`{{field}}`). */
  const insertTextAtCaret = useCallback(
    (text: string) => {
      if (!openBand) return;
      const side = activeSideRef.current;
      const element = fieldRefs.current[side];
      const variant = bandVariantOf(openBand);
      const template = (bandsOfVariant(pageSetup, variant)[openBand.band] ?? pageSetup[openBand.band])[side];
      const selection =
        element && element.selectionStart !== null && element.selectionEnd !== null
          ? { start: element.selectionStart, end: element.selectionEnd }
          : { start: template.length, end: template.length };
      const start = Math.min(selection.start, selection.end);
      const end = Math.max(selection.start, selection.end);
      const next = template.slice(0, start) + text + template.slice(end);
      if (isBandTemplateTooLong(next)) return;
      // A chip reached by keyboard holds the focus: the field takes it back, so
      // typing continues behind the placeholder.
      element?.focus();
      setPageSetup((prev) =>
        withBandEdit(prev, openBand.band, side, next, variant, {
          tracking,
          author,
          date: new Date().toISOString(),
          newChangeId,
        }),
      );
      queueCaret(side, start + text.length, start + text.length);
    },
    [author, openBand, pageSetup, queueCaret, setPageSetup, tracking],
  );

  // A click anywhere outside the band, its tools and the bars of the canvas
  // ends the editing. The bars are chrome, not the page: a merge chip writes
  // its placeholder into the open band, and a bar that stands under the band's
  // tools keeps its place while the pointer is on it.
  useEffect(() => {
    if (!openBand) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest('.ow-band, .ow-band-row, .ow-merge-bar, .ow-find-bar')) return;
      closeBand();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [closeBand, openBand]);

  // Escape closes the band when the focus fell out of it onto the body, where
  // no handler of the band is in reach — a print-media round trip hides the
  // field and the browser takes the focus off it. The listener sits in the
  // capture phase of the document, ahead of the menus, panels and bars, which
  // listen on the bubble phase, and the key stops here: one Escape closes the
  // band alone, and whatever is open beside it keeps the next. The suite
  // modal listens on the window in the capture phase and stays ahead of this.
  // A surface that holds the focus is not on this route.
  useEffect(() => {
    if (!openBand) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.activeElement !== document.body) return;
      event.preventDefault();
      event.stopPropagation();
      closeBand();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [closeBand, openBand]);

  return {
    openBand,
    caretSignal,
    openBandAt,
    closeBand,
    setHalfValue,
    queueCaret,
    insertTokenAtCaret,
    insertTextAtCaret,
    registerBandField,
    markActiveField,
  };
}

export type BandEditing = ReturnType<typeof useBandEditing>;

/**
 * Everything a band on the page needs to open and edit itself; the app builds
 * it once from `useBandEditing` and hands it to every band.
 */
export type BandSlot = Pick<
  BandEditing,
  | 'openBand'
  | 'caretSignal'
  | 'openBandAt'
  | 'closeBand'
  | 'setHalfValue'
  | 'queueCaret'
  | 'registerBandField'
  | 'markActiveField'
>;
