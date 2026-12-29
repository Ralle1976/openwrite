import React, { useRef } from 'react';
import type { Editor } from '@tiptap/react';
import {
  BookMarked,
  BookOpen,
  FileCode2,
  FilePlus2,
  FileSpreadsheet,
  ImagePlus,
  Library,
  ListTree,
  Minus,
  PanelBottom,
  PanelTop,
  PenTool,
  Quote,
  SeparatorHorizontal,
  Sigma,
  SlidersHorizontal,
  Smile,
  Superscript,
  Table as TableIcon,
} from 'lucide-react';
import { SAFE_IMAGE_ACCEPT } from '../../core/htmlSanitizer';
import { useI18n } from '../../i18n/context';
import { LinkPopover } from '../LinkPopover';

export interface RibbonInsertTabProps {
  editor: Editor;
  disabled?: boolean;
  onNewDocument: () => void;
  onInvalidLink: () => void;
  onStatusMessage?: (message: string) => void;
  onOpenPageSetup: () => void;
  onEditHeader: () => void;
  onEditFooter: () => void;
  onOpenMerge: () => void;
  onOpenLibrary: () => void;
  onOpenEquation?: () => void;
  onOpenSymbols?: () => void;
  onOpenSignature?: () => void;
  showReferencesRail?: boolean;
  onToggleReferencesRail?: () => void;
}

export const RibbonInsertTab: React.FC<RibbonInsertTabProps> = ({
  editor,
  disabled,
  onNewDocument,
  onInvalidLink,
  onStatusMessage,
  onOpenPageSetup,
  onEditHeader,
  onEditFooter,
  onOpenMerge,
  onOpenLibrary,
  onOpenEquation,
  onOpenSymbols,
  onOpenSignature,
  showReferencesRail = false,
  onToggleReferencesRail,
}) => {
  const { t } = useI18n();
  const imageInputRef = useRef<HTMLInputElement>(null);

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
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onNewDocument}
            title={t('topbar.newTitle')}
          >
            <FilePlus2 size={14} />
            <span>{t('topbar.new')}</span>
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={() => editor.chain().focus().setPageBreak().run()}
            title={t('toolbar.pageBreak')}
          >
            <SeparatorHorizontal size={14} />
            <span>{t('editor.pageBreakLabel')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${editor.isActive('tableOfContents') ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => editor.chain().focus().insertTableOfContents().run()}
            title={t('toc.insertTitle')}
          >
            <ListTree size={14} />
            <span>{t('toc.insertLabel')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.pages')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${editor.isActive('table') ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title={t('toolbar.insertTable')}
          >
            <TableIcon size={14} />
            <span>{t('ribbon.group.tables')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.tables')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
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
          <LinkPopover editor={editor} disabled={disabled} onInvalidLink={onInvalidLink} />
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
          {onOpenEquation && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn"
              disabled={disabled}
              onClick={onOpenEquation}
              title={t('ribbon.equationTitle')}
            >
              <Sigma size={14} />
              <span>{t('ribbon.equation')}</span>
            </button>
          )}
          {onOpenSymbols && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn"
              disabled={disabled}
              onClick={onOpenSymbols}
              title={t('ribbon.symbolTitle')}
            >
              <Smile size={14} />
              <span>{t('ribbon.symbol')}</span>
            </button>
          )}
          {onOpenSignature && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn"
              disabled={disabled}
              onClick={onOpenSignature}
              title={t('signature.ribbonTitle')}
            >
              <PenTool size={14} />
              <span>{t('signature.ribbonButton')}</span>
            </button>
          )}
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.mediaLinks')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onEditHeader}
            title={t('ribbon.editHeaderTitle')}
          >
            <PanelTop size={14} />
            <span>{t('ribbon.editHeader')}</span>
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onEditFooter}
            title={t('ribbon.editFooterTitle')}
          >
            <PanelBottom size={14} />
            <span>{t('ribbon.editFooter')}</span>
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onOpenPageSetup}
            title={t('topbar.pageSetupTitle')}
          >
            <SlidersHorizontal size={14} />
            <span>{t('topbar.pageSetup')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.headerFooter')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onOpenMerge}
            title={t('ribbon.mailMergeTitle')}
          >
            <FileSpreadsheet size={14} />
            <span>{t('ribbon.mailMerge')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.mailMerge')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onOpenLibrary}
            title={t('library.openTitle')}
          >
            <Library size={14} />
            <span>{t('library.open')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.library')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          {onToggleReferencesRail && (
            <button
              type="button"
              className={`ow-tool-btn ow-ribbon-text-btn ${showReferencesRail ? 'is-active' : ''}`}
              disabled={disabled}
              aria-pressed={showReferencesRail}
              onClick={onToggleReferencesRail}
              title={t('ribbon.referencesTitle')}
            >
              <BookMarked size={14} />
              <span>{t('ribbon.references')}</span>
            </button>
          )}
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${editor.isActive('bibliography') ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => editor.chain().focus().insertBibliography().run()}
            title={t('ribbon.insertBibliographyTitle')}
          >
            <BookOpen size={14} />
            <span>{t('ribbon.insertBibliography')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.references')}</span>
      </div>
    </>
  );
};
