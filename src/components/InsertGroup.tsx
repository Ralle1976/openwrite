import React, { useRef } from 'react';
import type { Editor } from '@tiptap/react';
import { SAFE_IMAGE_ACCEPT } from '../core/htmlSanitizer';
import { useI18n } from '../i18n/context';
import {
  FileCode2,
  ImagePlus,
  Minus,
  Quote,
  SeparatorHorizontal,
  Superscript,
  Table as TableIcon,
} from 'lucide-react';

interface InsertGroupProps {
  editor: Editor | null;
  disabled?: boolean;
  onStatusMessage?: (message: string) => void;
}

/**
 * The insert group of the formatting toolbar: quote, code block, divider,
 * page break, image and table. The image button carries the hidden file
 * input that turns the chosen file into an embedded picture.
 */
export const InsertGroup: React.FC<InsertGroupProps> = ({ editor, disabled, onStatusMessage }) => {
  const { t } = useI18n();
  const imageInputRef = useRef<HTMLInputElement>(null);

  if (!editor) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        onStatusMessage?.(t('status.unsupportedImage'));
        return;
      }
      const defaultAlt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      const inserted = editor.chain().focus().setImageBlock({ src: result, alt: defaultAlt, width: 75 }).run();
      if (!inserted) {
        onStatusMessage?.(t('status.unsupportedImage'));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="ow-tool-group">
      <button
        type="button"
        className={`ow-tool-btn ${editor.isActive('blockquote') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        title={t('toolbar.blockquote')}
      >
        <Quote size={14} />
      </button>
      <button
        type="button"
        className={`ow-tool-btn ${editor.isActive('codeBlock') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        title={t('toolbar.codeBlock')}
      >
        <FileCode2 size={14} />
      </button>
      <button
        type="button"
        className="ow-tool-btn"
        disabled={disabled}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title={t('toolbar.horizontalRule')}
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        className="ow-tool-btn"
        disabled={disabled}
        onClick={() => editor.chain().focus().insertFootnote().run()}
        title={t('toolbar.insertFootnote')}
      >
        <Superscript size={14} />
      </button>
      <button
        type="button"
        className="ow-tool-btn"
        disabled={disabled}
        onClick={() => editor.chain().focus().setPageBreak().run()}
        title={t('toolbar.pageBreak')}
      >
        <SeparatorHorizontal size={14} />
      </button>

      <input
        ref={imageInputRef}
        type="file"
        accept={SAFE_IMAGE_ACCEPT}
        style={{ display: 'none' }}
        onChange={handleImageFile}
      />
      <button
        type="button"
        className="ow-tool-btn"
        disabled={disabled}
        onClick={() => imageInputRef.current?.click()}
        title={t('toolbar.embedImage')}
      >
        <ImagePlus size={14} />
      </button>

      <button
        type="button"
        className={`ow-tool-btn ${editor.isActive('table') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() =>
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
        title={t('toolbar.insertTable')}
      >
        <TableIcon size={14} />
      </button>
    </div>
  );
};
