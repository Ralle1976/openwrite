import React, { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Link as LinkIcon } from 'lucide-react';
import { hasUnsafeScheme } from '../core/htmlSanitizer';
import { useI18n } from '../i18n/context';
import { ToolbarPopover } from './ToolbarPopover';

interface LinkPopoverProps {
  editor: Editor | null;
  disabled?: boolean;
  onInvalidLink?: () => void;
}

/**
 * The link editor.
 *
 * A `window.prompt()` cannot show a hint, cannot be styled and blocks the
 * editor while it is open, so the link is edited in a small panel that opens
 * under the button of the format ribbon.
 */
export const LinkPopover: React.FC<LinkPopoverProps> = ({ editor, disabled, onInvalidLink }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPanel = () => {
    const href = (editor?.getAttributes('link').href as string | undefined) ?? '';
    setValue(href);
    setError('');
    setOpen(true);
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!editor) return null;

  /**
   * Select the word under the caret.
   *
   * A link needs a text to belong to: with a collapsed caret the word around
   * it is taken, the way Word and LibreOffice Writer do it.
   */
  const selectWordUnderCaret = (): boolean => {
    const { $from, empty } = editor.state.selection;
    if (!empty) return true;

    const after = $from.parent.childAfter($from.parentOffset);
    const before = after.node ? null : $from.parent.childBefore($from.parentOffset);
    const child = after.node ? after : before;
    if (!child?.node?.isText) return false;

    const text = child.node.text ?? '';
    const base = $from.start() + child.offset;
    const caret = $from.parentOffset - child.offset;
    let start = caret;
    let end = caret;
    while (start > 0 && !/\s/.test(text[start - 1])) start -= 1;
    while (end < text.length && !/\s/.test(text[end])) end += 1;
    if (end <= start) return false;

    editor.commands.setTextSelection({ from: base + start, to: base + end });
    return true;
  };

  const apply = () => {
    const trimmed = value.trim();
    if (trimmed === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setOpen(false);
      return;
    }
    // TipTap silently drops unsafe hrefs, which leaves the toolbar looking
    // broken — reject them up front so the user gets feedback instead.
    if (hasUnsafeScheme(trimmed)) {
      setError(t('toolbar.linkUnsafe'));
      onInvalidLink?.();
      return;
    }
    selectWordUnderCaret();
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    setOpen(false);
  };

  return (
    <div className="ow-link-popover">
      <button
        ref={buttonRef}
        type="button"
        className={`ow-tool-btn ${editor.isActive('link') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        title={t('toolbar.insertLink')}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <LinkIcon size={14} />
      </button>

      <ToolbarPopover
        open={open}
        anchorRef={buttonRef}
        label={t('toolbar.linkPanelLabel')}
        align="left"
        width={360}
        className="ow-link-panel"
        onClose={() => setOpen(false)}
      >
        <input
          ref={inputRef}
          type="text"
          className="ow-link-input"
          value={value}
          placeholder="https://example.org"
          onChange={(event) => {
            setValue(event.target.value);
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            }
          }}
          aria-label={t('toolbar.linkUrlAriaLabel')}
        />
        <button type="button" className="ow-btn ow-btn-compact" onClick={apply}>
          {t('toolbar.linkApply')}
        </button>
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          onClick={() => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            setOpen(false);
          }}
        >
          {t('toolbar.linkRemove')}
        </button>
        {error && (
          <span className="ow-link-error" role="alert">
            {error}
          </span>
        )}
      </ToolbarPopover>
    </div>
  );
};
