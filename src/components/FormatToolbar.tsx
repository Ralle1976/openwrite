import React from 'react';
import type { Editor } from '@tiptap/react';
import { useI18n } from '../i18n/context';
import { LinkPopover } from './LinkPopover';
import { ChangesPanel } from './ChangesPanel';
import { InsertGroup } from './InsertGroup';
import { ProofingPanel } from './ProofingPanel';
import { TypographyExtras } from './TypographyExtras';
import type { ProofingController } from '../hooks/useProofing';
import type { BandChange } from '../core/bandChangeReview';
import type { TipTapNode } from '../types/document';
import {
  Bold,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  MessageSquarePlus,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';

export interface FormatToolbarProps {
  editor: Editor | null;
  disabled?: boolean;
  canAddComment?: boolean;
  onAddComment?: () => void;
  onInvalidLink?: () => void;
  /** True while the changes are recorded. */
  trackingChanges?: boolean;
  onTrackingChangesChange?: (tracking: boolean) => void;
  /** The name new changes carry; it lives in the session next to the switch. */
  author?: string;
  onAuthorChange?: (author: string) => void;
  /** The document snapshot; it rebuilds the list of the open changes. */
  docSnapshot?: TipTapNode;
  /** The open changes of the bands, next to the ones of the body. */
  bandChanges?: BandChange[];
  onResolveBandChange?: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges?: (decision: 'accept' | 'reject') => void;
  /** The proofing: its findings, its language and the commands of its panel. */
  proofing?: ProofingController;
}

export const FormatToolbar: React.FC<FormatToolbarProps> = ({
  editor,
  disabled,
  canAddComment,
  onAddComment,
  onInvalidLink,
  trackingChanges,
  onTrackingChangesChange,
  author,
  onAuthorChange,
  docSnapshot,
  bandChanges,
  onResolveBandChange,
  onResolveAllBandChanges,
  proofing,
}) => {
  const { t } = useI18n();

  if (!editor) return null;

  return (
    <div className="ow-toolbar" role="toolbar" aria-label={t('toolbar.ariaLabel')}>
      <div className="ow-tool-group">
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
          title={t('toolbar.undo')}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
          title={t('toolbar.redo')}
        >
          <Redo2 size={14} />
        </button>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group">
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          title={t('toolbar.h1')}
        >
          <Heading1 size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          title={t('toolbar.h2')}
        >
          <Heading2 size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          title={t('toolbar.h3')}
        >
          <Heading3 size={14} />
        </button>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group">
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('bold') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title={t('toolbar.bold')}
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('italic') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title={t('toolbar.italic')}
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('underline') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title={t('toolbar.underline')}
        >
          <Underline size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('strike') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          title={t('toolbar.strikethrough')}
        >
          <Strikethrough size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('code') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleCode().run()}
          title={t('toolbar.inlineCode')}
        >
          <Code size={14} />
        </button>

        <TypographyExtras editor={editor} disabled={disabled} />
        <LinkPopover editor={editor} disabled={disabled} onInvalidLink={onInvalidLink} />
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group">
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('bulletList') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title={t('toolbar.bulletList')}
        >
          <List size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('orderedList') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title={t('toolbar.orderedList')}
        >
          <ListOrdered size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${editor.isActive('taskList') ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          title={t('toolbar.taskList')}
        >
          <CheckSquare size={14} />
        </button>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group">
        <InsertGroup editor={editor} disabled={disabled} />
      </div>

      {onAddComment && (
        <>
          <span className="ow-tool-divider" />
          <div className="ow-tool-group">
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled || !canAddComment}
              onClick={onAddComment}
              title={
                canAddComment ? t('toolbar.addComment') : t('toolbar.addCommentDisabled')
              }
            >
              <MessageSquarePlus size={14} />
            </button>
          </div>
        </>
      )}

      {onTrackingChangesChange && (
        <>
          <span className="ow-tool-divider" />
          <div className="ow-tool-group">
            <ChangesPanel
              editor={editor}
              disabled={disabled}
              tracking={Boolean(trackingChanges)}
              onTrackingChange={onTrackingChangesChange}
              author={author ?? ''}
              onAuthorChange={onAuthorChange ?? (() => undefined)}
              docSnapshot={docSnapshot ?? { type: 'doc', content: [] }}
              bandChanges={bandChanges}
              onResolveBandChange={onResolveBandChange}
              onResolveAllBandChanges={onResolveAllBandChanges}
            />
          </div>
        </>
      )}

      {proofing && (
        <>
          <span className="ow-tool-divider" />
          <div className="ow-tool-group">
            <ProofingPanel editor={editor} proofing={proofing} disabled={disabled} />
          </div>
        </>
      )}
    </div>
  );
};